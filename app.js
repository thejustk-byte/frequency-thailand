const $=s=>document.querySelector(s), C=FrequencyCrypto, PROFILE="frequency-encrypted-profile-v1";
const list=$("#messages"),input=$("#messageInput"),form=$("#messageForm"),send=form.querySelector("button");
let presence=null,chatOpen=false;
let client,key,room="",secret="",invite="",channel,topics=[],active="",messages=[],connected=false,epoch=0;
const params=new URLSearchParams(location.hash.slice(1));
let saved={};try{saved=JSON.parse(localStorage.getItem(PROFILE)||"{}")}catch{}
secret=params.get("key")||saved.secret||"";invite=params.get("invite")||saved.invite||"";
$("#displayName").value=saved.name||"";
function status(text,kind=""){ $("#relayStatus").textContent=text;$("#relayStatus").dataset.kind=kind}
function enabled(yes){input.disabled=!yes;send.disabled=!yes;$("#joinVoice").disabled=!yes;$("#chatTag").textContent=yes?"ENCRYPTED · LIVE":"DISCONNECTED"}
function persist(){localStorage.setItem(PROFILE,JSON.stringify({name:$("#displayName").value.trim(),secret,invite}))}
function url(){return location.origin+location.pathname+"?build=11#invite="+encodeURIComponent(invite)+"&key="+encodeURIComponent(secret)}
function showInvite(){
 $("#invitePanel").hidden=false;$("#inviteQr").replaceChildren();
 $("#inviteLink").href=url();$("#inviteLink").textContent="Open encrypted crew invitation";
 if(window.QRCode)new QRCode($("#inviteQr"),{text:url(),width:256,height:256,correctLevel:QRCode.CorrectLevel.M});
}
async function auth(){
 if(!crypto.subtle)throw new Error("Encryption requires HTTPS and a supported browser.");
 client=FrequencyAccess.client;
 await FrequencyAccess.requireUser();
}

function render(){
 list.replaceChildren();
 if(!messages.length){const el=document.createElement("div");el.className="empty";el.textContent="No encrypted messages in this conversation yet.";list.append(el)}
 for(const m of messages){const el=document.createElement("div");el.className="bubble";
 const sender=document.createElement("b");sender.textContent=m.sender;
 const body=document.createElement("span");body.textContent=m.body;
 const time=document.createElement("time");time.textContent=new Date(m.created_at).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});
 el.append(sender,body,time);list.append(el)}
 list.scrollTop=list.scrollHeight;
}
async function decode(row){
 const value=await C.open(key,row,"message");
 if(typeof value.body!=="string"||typeof value.sender!=="string")throw new Error("Invalid message");
 return {...row,body:value.body,sender:value.sender};
}
function append(m){if(!messages.some(x=>x.id===m.id)){messages.push(m);messages.sort((a,b)=>a.created_at.localeCompare(b.created_at));messages=messages.slice(-60);render()}}
function options(){
 const buttons=$("#conversationList");buttons.replaceChildren();
  for(const t of topics){const button=document.createElement("button");button.type="button";button.className="conversation-card";button.textContent=t.name;button.addEventListener("click",()=>{chatOpen=true;switchTopic(t.id);document.querySelector('[data-view="chats"]').click()});buttons.append(button)}
 const el=$("#topicSelect");el.replaceChildren();
 for(const t of topics){const option=document.createElement("option");option.value=t.id;option.textContent=t.name;el.append(option)}
 el.value=active;
}
async function loadTopics(){
 const current=room,version=epoch,ownKey=key;
 const result=await client.from("encrypted_topics").select("*").eq("room_id",current).order("created_at");
 if(result.error)throw result.error;
 const decoded=await Promise.all(result.data.map(async row=>{const value=await C.open(ownKey,row,"topic");if(typeof value.name!=="string")throw new Error("Invalid topic");return {...row,name:value.name}}));
 if(current!==room||version!==epoch)return;
 topics=decoded;options();
}
async function addTopic(name){
 const id=crypto.randomUUID(), envelope=await C.seal(key,{name},"topic",room,id,id);
 const result=await client.from("encrypted_topics").insert({id,room_id:room,...envelope});
 if(result.error)throw result.error;return id;
}
async function switchTopic(id){
 await leaveVoice();
 const version=++epoch,current=room;active=id;input.value="";messages=[];render();enabled(false);options();
 $("#conversationTitle").textContent=topics.find(t=>t.id===id)?.name||"Conversation";const groupTabSelected=document.querySelector('[data-view="groups"]')?.getAttribute("aria-current")==="page";$("#homeView").hidden=!groupTabSelected;$("#chatView").hidden=groupTabSelected;status("Loading conversation…");
 const result=await client.from("encrypted_messages").select("*").eq("room_id",current).eq("topic_id",id).order("created_at",{ascending:false}).limit(60);
 if(result.error){if(version===epoch)status(result.error.message,"error");return}
 try{
  const rows=await Promise.all(result.data.map(decode));
  if(version!==epoch||current!==room)return;
  const live=messages;messages=[];for(const row of [...rows.reverse(),...live])append(row);
  render();enabled(connected);status("Encrypted conversation · "+(connected?"live":"reconnecting"),"ok");
 }catch{if(version===epoch){enabled(false);status("Cannot decrypt this conversation. Use the correct encrypted crew invitation.","error")}}
}
async function enter(mode){
 await leaveVoice();if(presence){presence.stop();presence=null}chatOpen=true;
 const name=$("#displayName").value.trim();if(!name){status("Enter your name.","error");return}
 $("#createRelay").disabled=true;$("#connectRelay").disabled=true;enabled(false);connected=false;++epoch;
 try{
  if(channel){await client.removeChannel(channel);channel=null}
  if(mode==="create"){secret=C.newSecret();invite=Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,"0")).join("")}
  key=await C.key(secret);await auth();
  const result=await client.rpc(mode==="create"?"create_encrypted_crew":"join_crew_room",{p_invite_code:invite});
  if(result.error)throw result.error;room=result.data;topics=[];active="";messages=[];
  const flag=await client.from("crew_rooms").select("encrypted").eq("id",room).single();
  if(flag.error)throw flag.error;if(!flag.data.encrypted)throw new Error("This is an older plaintext crew. Create an encrypted crew and share its new QR.");
  if(mode==="create")for(const name of ["General","Tomorrowland","Chiang Mai"])await addTopic(name);
  await loadTopics();if(!topics.length)throw new Error("No encrypted conversations found. Ask the creator to finish setting up this crew.");
  active=topics[0].id;options();showInvite();persist();$("#topicPanel").hidden=false;await FrequencyAccess.roomChanged(room);
  $("#welcome").hidden=true;$("#crewHome").hidden=false;$("#hero").hidden=true;
  presence=new FrequencyPresence({client,key,room,name});
  presence.start().catch(()=>{$("#presenceNote").textContent="Member status unavailable. You can still chat."});
  const current=room;
  channel=client.channel("encrypted-crew-"+current)
   .on("postgres_changes",{event:"INSERT",schema:"public",table:"encrypted_messages",filter:"room_id=eq."+current},async event=>{
    const version=epoch,id=active;if(event.new.topic_id!==id||room!==current)return;
    try{const row=await decode(event.new);if(version===epoch&&active===id&&room===current)append(row)}
    catch{status("An encrypted message could not be verified.","error")}
   })
   .on("postgres_changes",{event:"INSERT",schema:"public",table:"encrypted_topics",filter:"room_id=eq."+current},()=>loadTopics().catch(()=>status("A conversation could not be decrypted.","error")))
   .subscribe(async state=>{
    if(room!==current)return;
    if(state==="SUBSCRIBED"){connected=true;await switchTopic(active)}
    else if(["CHANNEL_ERROR","CLOSED","TIMED_OUT"].includes(state)){connected=false;enabled(false);status("Connection interrupted. Rejoin to reconnect.","error")}
   });
 }catch(error){enabled(false);$("#topicPanel").hidden=true;$("#welcome").hidden=false;$("#crewHome").hidden=true;status(error.name==="OperationError"?"Wrong encryption key or modified data. Ask for the correct QR.":error.message,"error")}
 finally{$("#createRelay").disabled=false;$("#connectRelay").disabled=false}
}
$("#createRelay").addEventListener("click",()=>enter("create"));
$("#connectRelay").addEventListener("click",()=>enter("join"));
$("#topicSelect").addEventListener("change",e=>{chatOpen=true;switchTopic(e.target.value)});
$("#newTopicForm").addEventListener("submit",async event=>{
 event.preventDefault();const name=$("#newTopicName").value.trim();if(!name||!room||!connected)return;
 const button=event.currentTarget.querySelector("button");button.disabled=true;
 try{const id=await addTopic(name);await loadTopics();$("#newTopicName").value="";chatOpen=true;await switchTopic(id);document.querySelector('[data-view="chats"]').click()}
 catch(error){status(error.message,"error")}finally{button.disabled=false}
});
form.addEventListener("submit",async event=>{
 event.preventDefault();const body=input.value.trim(),sender=$("#displayName").value.trim();
 if(!body||!sender||input.disabled)return;
 const id=crypto.randomUUID(),current=room,topic=active,version=epoch;send.disabled=true;
 try{
  const envelope=await C.seal(key,{body,sender},"message",current,topic,id);
  const result=await client.from("encrypted_messages").insert({id,room_id:current,topic_id:topic,...envelope}).select().single();
  if(result.error)throw result.error;
  if(version===epoch&&room===current&&active===topic){append(await decode(result.data));if(input.value.trim()===body)input.value=""}
 }catch(error){status("Encrypted message was not sent: "+error.message,"error")}
 finally{send.disabled=!connected||input.disabled}
});
$("#copyInvite").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(url());status("Encrypted invitation copied. Share it privately.","ok")}catch{status("Open the invitation link and copy its complete address.")}});
$("#locate").addEventListener("click",()=>{if(!navigator.geolocation)return;navigator.geolocation.getCurrentPosition(pos=>{$("#coords").textContent=pos.coords.latitude.toFixed(5)+", "+pos.coords.longitude.toFixed(5);$("#locationNote").textContent="Only on this device; never sent."},()=>{$("#coords").textContent="Location unavailable"})});
function net(){$("#networkText").textContent=navigator.onLine?"Internet available":"Offline"}
addEventListener("online",net);addEventListener("offline",net);net();enabled(false);render();
if(params.has("invite")&&!params.has("key"))status("This old QR has no encryption key. Create an encrypted crew and share its new QR.","error");
else if(secret&&invite)status("Encrypted invitation ready. Enter your name and tap Join crew.");
else status("Create an encrypted crew. Old plaintext conversations remain archived separately.");
if("serviceWorker"in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});

let voice=null;
function voiceStatus(text){$("#voiceStatus").textContent=text}
function voiceReady(yes){$("#pttButton").disabled=!yes}
function voiceTalking(yes){$("#pttButton").classList.toggle("talking",yes);$("#pttLabel").textContent=yes?"TRANSMITTING · RELEASE TO STOP":"HOLD TO SPEAK"}
async function leaveVoice(){if(voice){const old=voice;voice=null;await old.leave()}$("#leaveVoice").hidden=true;$("#joinVoice").hidden=false;$("#pttButton").disabled=true}
$("#joinVoice").addEventListener("click",async()=>{
 if(!room||!active||!connected||voice)return;
 $("#joinVoice").disabled=true;
 const newVoice=new FrequencyVoice({client,key,room,topic:active,onStatus:voiceStatus,onReady:voiceReady,onTalking:voiceTalking});voice=newVoice;
 try{await newVoice.join();if(voice===newVoice){$("#joinVoice").hidden=true;$("#leaveVoice").hidden=false}}
 catch(error){voice=null;voiceStatus(error.name==="NotAllowedError"?"Microphone permission denied. Allow it in browser settings and rejoin.":error.message)}
 finally{$("#joinVoice").disabled=!connected}
});
$("#leaveVoice").addEventListener("click",leaveVoice);
const ptt=$("#pttButton");
ptt.addEventListener("pointerdown",event=>{if(ptt.disabled)return;event.preventDefault();ptt.setPointerCapture(event.pointerId);voice?.talk(true)});
for(const type of ["pointerup","pointercancel","lostpointercapture"])ptt.addEventListener(type,()=>voice?.talk(false));
ptt.addEventListener("keydown",event=>{if([" ","Enter"].includes(event.key)&&!event.repeat){event.preventDefault();voice?.talk(true)}});
ptt.addEventListener("keyup",()=>voice?.talk(false));
addEventListener("blur",()=>voice?.talk(false));
addEventListener("pagehide",()=>{voice?.talk(false);voice?.stream?.getTracks().forEach(track=>track.stop())});
document.addEventListener("visibilitychange",()=>{if(document.hidden)leaveVoice()});

$("#backConversations").addEventListener("click",async()=>{await leaveVoice();chatOpen=false;document.querySelector('[data-view="groups"]').click()});
FrequencyAccess.beforeEmail=persist;
(async()=>{
 try{const verified=await FrequencyAccess.init();
 if(verified&&saved.name&&invite&&secret){status("Opening your crew…");await enter("join")}
 else if(verified)status("Email verified. Open your crew’s private QR to join, or create a crew if you are the owner.");
 else status("Sign in with the email approved by your crew owner.");
 }catch(error){status(error.message,"error")}
})();

