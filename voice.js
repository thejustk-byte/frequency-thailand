/* Live WebRTC mesh. Audio uses DTLS-SRTP; SDP/ICE are encrypted with the crew key. */
globalThis.FrequencyVoice = class {
 constructor({client,key,room,topic,onStatus,onReady,onTalking}){
  Object.assign(this,{client,key,room,topic,onStatus,onReady,onTalking});
  this.id=crypto.randomUUID();this.peers=new Map();this.seen=new Set();this.active=false;this.holding=false;
 }
 async join(){
  this.active=true;this.onStatus("Allow microphone access to join voice. Audio is sent only while holding.");
  try{
   this.context=new (window.AudioContext||window.webkitAudioContext)();await this.context.resume();
   this.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
   this.stream.getAudioTracks().forEach(track=>track.enabled=false);
   if(!this.active){this.stream.getTracks().forEach(track=>track.stop());return}
   const session=await this.client.auth.getSession();this.user=session.data.session.user.id;
   const result=await this.client.from("voice_peers").insert({id:this.id,room_id:this.room,topic_id:this.topic});
   if(result.error)throw result.error;
   this.channel=this.client.channel("voice-"+this.id)
    .on("postgres_changes",{event:"INSERT",schema:"public",table:"voice_signals",filter:"to_id=eq."+this.id},event=>this.receive(event.new))
    .subscribe(state=>{
     if(state==="SUBSCRIBED"){this.sync();this.timer=setInterval(()=>this.sync(),8000)}
     else if(["TIMED_OUT","CHANNEL_ERROR","CLOSED"].includes(state)&&this.active){this.talk(false);this.onReady(false);this.onStatus("Voice signaling disconnected. Leave voice and rejoin.")}
    });
  }catch(error){await this.leave();throw error}
 }
 async signal(to,value){
  if(!this.active)return;
  const id=crypto.randomUUID(), payload={...value,from:this.id,to,sentAt:Date.now()};
  const envelope=await FrequencyCrypto.seal(this.key,payload,"signal",this.room,this.topic,id);
  const result=await this.client.from("voice_signals").insert({id,room_id:this.room,topic_id:this.topic,from_id:this.id,to_id:to,...envelope});
  if(result.error)throw result.error;
 }
 async sync(){
  if(!this.active||this.syncing)return;this.syncing=true;
  try{
   const update=await this.client.from("voice_peers").update({seen_at:new Date().toISOString()}).eq("id",this.id);
   if(update.error)throw update.error;
   const result=await this.client.from("voice_peers").select("id").eq("room_id",this.room).eq("topic_id",this.topic).gt("seen_at",new Date(Date.now()-30000).toISOString());
   if(result.error)throw result.error;if(!this.active)return;
   const ids=new Set(result.data.map(p=>p.id));
   for(const [id,peer] of this.peers)if(!ids.has(id)){peer.pc.close();peer.audio?.disconnect();this.peers.delete(id)}
   for(const p of result.data)if(p.id!==this.id&&!this.peers.has(p.id)){
    const peer=this.peer(p.id);
    if(this.id<p.id){await peer.pc.setLocalDescription(await peer.pc.createOffer());await this.signal(p.id,{type:"offer",sdp:peer.pc.localDescription.toJSON()})}
   }
   this.report();
   await this.client.from("voice_signals").delete().eq("user_id",this.user).lt("created_at",new Date(Date.now()-120000).toISOString());
  }catch(error){if(this.active)this.onStatus("Voice connection error: "+error.message)}
  finally{this.syncing=false}
 }
 peer(id){
  if(this.peers.has(id))return this.peers.get(id);
  const pc=new RTCPeerConnection({iceServers:window.FREQUENCY_CONFIG?.iceServers||[{urls:"stun:stun.cloudflare.com:3478"}]});
  const peer={pc,candidates:[],chain:Promise.resolve()};this.peers.set(id,peer);
  this.stream.getTracks().forEach(track=>pc.addTrack(track,this.stream));
  pc.onicecandidate=event=>{if(event.candidate)this.signal(id,{type:"ice",candidate:event.candidate.toJSON()}).catch(()=>this.onStatus("Could not send network connection details."))};
  pc.ontrack=event=>{
   if(!this.active)return;
   const stream=event.streams[0]||new MediaStream([event.track]);
   peer.audio=this.context.createMediaStreamSource(stream);peer.audio.connect(this.context.destination);
  };
  pc.onconnectionstatechange=()=>this.report();
  return peer;
 }
 async receive(row){
  if(!this.active||row.room_id!==this.room||row.topic_id!==this.topic||row.to_id!==this.id||this.seen.has(row.id))return;
  this.seen.add(row.id);if(this.seen.size>1000)this.seen.delete(this.seen.values().next().value);
  try{
   const payload=await FrequencyCrypto.open(this.key,row,"signal");
   if(!this.active||payload.from!==row.from_id||payload.to!==this.id||Math.abs(Date.now()-payload.sentAt)>120000)return;
   const peer=this.peer(payload.from);
   peer.chain=peer.chain.then(async()=>{
    if(!this.active)return;
    if(payload.type==="offer"){
     await peer.pc.setRemoteDescription(payload.sdp);
     for(const candidate of peer.candidates)await peer.pc.addIceCandidate(candidate);peer.candidates=[];
     await peer.pc.setLocalDescription(await peer.pc.createAnswer());
     await this.signal(payload.from,{type:"answer",sdp:peer.pc.localDescription.toJSON()});
    }else if(payload.type==="answer"){
     await peer.pc.setRemoteDescription(payload.sdp);
     for(const candidate of peer.candidates)await peer.pc.addIceCandidate(candidate);peer.candidates=[];
    }else if(payload.type==="ice"){
     if(peer.pc.remoteDescription)await peer.pc.addIceCandidate(payload.candidate);else peer.candidates.push(payload.candidate);
    }
   }).catch(error=>{if(this.active)this.onStatus("Voice handshake failed: "+error.message)});
   await peer.chain;
  }catch{if(this.active)this.onStatus("An unverified voice signal was rejected.")}
 }
 report(){
  if(!this.active)return;
  const count=[...this.peers.values()].filter(peer=>peer.pc.connectionState==="connected").length;
  this.onReady(count>0);
  const failed=[...this.peers.values()].some(peer=>["failed","disconnected"].includes(peer.pc.connectionState));
  this.onStatus(count?count+" voice connection"+(count===1?"":"s")+" ready. Hold to speak.":failed?"Direct voice connection failed. A TURN relay may be needed on these networks.":"Voice joined. Waiting for friends to join this same conversation…");
  if(!count)this.talk(false);
 }
 talk(yes){
  this.holding=!!yes&&this.active&&[...this.peers.values()].some(peer=>peer.pc.connectionState==="connected");
  this.stream?.getAudioTracks().forEach(track=>track.enabled=this.holding);
  this.onTalking(this.holding);clearTimeout(this.safetyTimer);
  if(this.holding)this.safetyTimer=setTimeout(()=>this.talk(false),30000);
 }
 async leave(){
  this.talk(false);this.active=false;clearInterval(this.timer);clearTimeout(this.safetyTimer);
  this.stream?.getTracks().forEach(track=>track.stop());
  for(const peer of this.peers.values()){peer.pc.close();peer.audio?.disconnect()}this.peers.clear();
  await this.context?.close().catch(()=>{});
  if(this.channel)await this.client.removeChannel(this.channel);
  await this.client.from("voice_peers").delete().eq("id",this.id);
  this.onReady(false);this.onStatus("Voice left. Microphone released.");
 }
};
