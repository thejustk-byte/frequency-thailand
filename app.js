const $=s=>document.querySelector(s);
const LOCAL_KEY="frequency-relay-profile-v2";
const list=$("#messages"), form=$("#messageForm"), input=$("#messageInput"), sendButton=form.querySelector("button");
let client=null, channel=null, roomId="", messages=[];
const invitedCode = new URLSearchParams(location.hash.slice(1)).get("invite");
function inviteUrl(code){return location.origin+location.pathname+"?build=6#invite="+encodeURIComponent(code)}
function showInvite(code){const box=$("#invitePanel");box.hidden=false;const url=inviteUrl(code);$("#inviteLink").href=url;$("#inviteLink").textContent="Open crew invitation";const target=$("#inviteQr");target.innerHTML="";if(window.QRCode)new QRCode(target,{text:url,width:256,height:256,correctLevel:QRCode.CorrectLevel.M});else target.textContent="QR unavailable. Use the invitation link below.";}
function randomCode(){return Array.from(crypto.getRandomValues(new Uint8Array(24)),v=>v.toString(16).padStart(2,"0")).join("")}

function configured(){const c=window.FREQUENCY_CONFIG;return c&&c.supabaseUrl&&c.supabaseAnonKey&&!c.supabaseUrl.includes("YOUR-PROJECT")&&!c.supabaseAnonKey.includes("YOUR-PUBLISHABLE")}
function time(value){return new Intl.DateTimeFormat(undefined,{hour:"2-digit",minute:"2-digit"}).format(new Date(value))}
function setRelayStatus(text,kind=""){const el=$("#relayStatus");el.textContent=text;el.dataset.kind=kind}
function setConnected(yes){input.disabled=!yes;sendButton.disabled=!yes;$("#chatTag").textContent=yes?"LIVE RELAY":"SETUP REQUIRED";$("#chatTag").classList.toggle("live",yes);input.placeholder=yes?"Type a crew message…":"Connect to write a crew message…"}
function render(){list.innerHTML="";if(!messages.length){list.innerHTML='<div class="empty">No crew messages yet.<br><small>Messages in this conversation will appear here.</small></div>';return}for(const item of messages){const el=document.createElement("div");el.className="bubble";const sender=document.createElement("b");sender.textContent=item.sender;const body=document.createElement("span");body.textContent=item.body;const stamp=document.createElement("time");stamp.textContent=time(item.created_at);el.append(sender,body,stamp);list.append(el)}list.scrollTop=list.scrollHeight}
function append(message){if(!messages.some(item=>item.id===message.id)){messages.push(message);messages=messages.slice(-60);render()}}
async function readyClient(){
  if(!configured())throw new Error("Relay is not configured yet.");
  if(!client)client=window.supabase.createClient(window.FREQUENCY_CONFIG.supabaseUrl,window.FREQUENCY_CONFIG.supabaseAnonKey);
  const {data:{session}}=await client.auth.getSession();
  if(!session){const {error}=await client.auth.signInAnonymously();if(error)throw error}
}
let activeTopic="General", viewVersion=0, connected=false, topicNames=[], drafts=new Map();
function topicOptions(names){
 topicNames=[...new Set(names)].sort((a,b)=>a==="General"?-1:b==="General"?1:a.localeCompare(b));
 const select=$("#topicSelect");select.replaceChildren();
 for(const name of topicNames){const option=document.createElement("option");option.value=name;option.textContent=name;select.append(option)}
 select.value=activeTopic;
}
async function loadTopics(){
 const currentRoom=roomId;
 const result=await client.from("crew_topics").select("name").eq("room_id",currentRoom);
 if(result.error)throw result.error;
 if(roomId===currentRoom)topicOptions(result.data.map(row=>row.name));
}
async function selectTopic(name){
 drafts.set(roomId+":"+activeTopic,input.value);
 activeTopic=name;const version=++viewVersion,currentRoom=roomId;
 messages=[];render();setConnected(false);$("#topicSelect").value=name;
 $("#conversationTitle").textContent=name;input.value=drafts.get(roomId+":"+name)||"";
 setRelayStatus("Loading "+name+"…");
 const result=await client.from("crew_messages_secure").select("id,room_id,topic,sender,body,created_at").eq("room_id",currentRoom).eq("topic",name).order("created_at",{ascending:false}).limit(60);
 if(version!==viewVersion||roomId!==currentRoom)return;
 if(result.error){setRelayStatus(result.error.message,"error");return}
 const incoming=messages;
 messages=[];for(const item of [...(result.data||[]).reverse(),...incoming])append(item);
 render();setConnected(connected);setRelayStatus(name+" · "+(connected?"Live conversation":"Reconnecting…"),connected?"ok":"");
}
async function enterRoom(mode){
 const sender=$("#displayName").value.trim(),code=mode==="create"?randomCode():$("#roomCode").value.trim();
 if(mode==="create")$("#roomCode").value=code;
 if(!sender||code.length<8){setRelayStatus("Enter your name and open your crew invitation.","error");return}
 $("#createRelay").disabled=true;$("#connectRelay").disabled=true;
 try{
  connected=false;setConnected(false);++viewVersion;
  if(channel){await client.removeChannel(channel);channel=null}
  await readyClient();
  const result=await client.rpc(mode==="create"?"create_crew_room":"join_crew_room",{p_invite_code:code});
  if(result.error)throw result.error;
  roomId=result.data;activeTopic="General";messages=[];input.value="";render();showInvite(code);
  await loadTopics();$("#topicPanel").hidden=false;
  const currentRoom=roomId;
  channel=client.channel("crew-messages-"+currentRoom)
   .on("postgres_changes",{event:"INSERT",schema:"public",table:"crew_messages_secure",filter:"room_id=eq."+currentRoom},payload=>{
     if(roomId===currentRoom&&(payload.new.topic||"General")===activeTopic)append(payload.new);
   })
   .on("postgres_changes",{event:"INSERT",schema:"public",table:"crew_topics",filter:"room_id=eq."+currentRoom},payload=>{
     if(roomId===currentRoom)topicOptions([...topicNames,payload.new.name]);
   })
   .subscribe(async status=>{
    if(roomId!==currentRoom)return;
    if(status==="SUBSCRIBED"){connected=true;await loadTopics();await selectTopic(activeTopic)}
    else if(["CHANNEL_ERROR","TIMED_OUT","CLOSED"].includes(status)){connected=false;setConnected(false);setRelayStatus("Connection interrupted. Rejoin your crew if it does not reconnect.","error")}
   });
  localStorage.setItem(LOCAL_KEY,JSON.stringify({sender,code}));
 }catch(error){setConnected(false);setRelayStatus(error.message||"Could not connect.","error")}
 finally{$("#createRelay").disabled=false;$("#connectRelay").disabled=false}
}
$("#topicSelect").addEventListener("change",event=>selectTopic(event.target.value));
$("#newTopicForm").addEventListener("submit",async event=>{
 event.preventDefault();if(!roomId)return;
 const name=$("#newTopicName").value.trim();if(!name)return;
 const button=event.currentTarget.querySelector("button");button.disabled=true;
 try{
  const result=await client.from("crew_topics").insert({room_id:roomId,name});
  if(result.error&&result.error.code!=="23505")throw result.error;
  await loadTopics();$("#newTopicName").value="";await selectTopic(name);
 }catch(error){setRelayStatus(error.message,"error")}finally{button.disabled=false}
});
$("#createRelay").addEventListener("click",()=>enterRoom("create"));
$("#connectRelay").addEventListener("click",()=>enterRoom("join"));
form.addEventListener("submit",async event=>{
 event.preventDefault();
 const body=input.value.trim(),sender=$("#displayName").value.trim(),sentRoom=roomId,sentTopic=activeTopic;
 if(!body||!client||!roomId||!connected||input.disabled)return;
 sendButton.disabled=true;
 try{
  const result=await client.from("crew_messages_secure").insert({room_id:sentRoom,topic:sentTopic,sender,body}).select("id,room_id,topic,sender,body,created_at").single();
  if(result.error)throw result.error;
  if(roomId===sentRoom&&activeTopic===sentTopic){append(result.data);if(input.value.trim()===body)input.value="";drafts.delete(sentRoom+":"+sentTopic);input.focus()}
 }catch(error){setRelayStatus("Message was not sent: "+error.message,"error")}
 finally{sendButton.disabled=!connected||input.disabled}
});
$("#locate").addEventListener("click",()=>{const out=$("#coords"),note=$("#locationNote");if(!navigator.geolocation){out.textContent="Geolocation unavailable";return}out.textContent="Requesting permission…";navigator.geolocation.getCurrentPosition(pos=>{out.textContent=pos.coords.latitude.toFixed(5)+", "+pos.coords.longitude.toFixed(5);note.textContent="Accuracy about "+Math.round(pos.coords.accuracy)+" m · stored only in this view"},err=>{out.textContent=err.code===1?"Permission denied":"Location unavailable";note.textContent="Allow location access in browser settings and try again."},{enableHighAccuracy:true,timeout:12000,maximumAge:60000})});
function net(){const online=navigator.onLine;$("#networkText").textContent=online?"Internet available":"Offline";$("#net").classList.toggle("online",online)}
addEventListener("online",net);addEventListener("offline",net);net();setConnected(false);render();const saved=JSON.parse(localStorage.getItem(LOCAL_KEY)||"{}");$("#displayName").value=saved.sender||"";$("#roomCode").value=invitedCode||saved.code||"";if(invitedCode){$("#createRelay").hidden=true;setRelayStatus("Invitation received. Enter your name and tap Join crew. Maximum 13 devices.");}if(!configured())setRelayStatus("Add the public Supabase settings to frequency-config.js, then create or join a room.");if("serviceWorker"in navigator&&location.protocol!=="file:")navigator.serviceWorker.register("./sw.js").catch(()=>{});
$("#copyInvite").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(inviteUrl($("#roomCode").value.trim()));setRelayStatus("Invitation link copied.","ok")}catch{setRelayStatus("Open the invitation link below and copy its address.")}});
