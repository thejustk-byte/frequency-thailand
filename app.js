const $=s=>document.querySelector(s);
const LOCAL_KEY="frequency-relay-profile-v1";
const list=$("#messages"), form=$("#messageForm"), input=$("#messageInput"), sendButton=form.querySelector("button");
let client=null, channel=null, room="", messages=[];

function configured(){
  const c=window.FREQUENCY_CONFIG;
  return c && c.supabaseUrl && c.supabaseAnonKey &&
    !c.supabaseUrl.includes("YOUR-PROJECT") && !c.supabaseAnonKey.includes("YOUR-PUBLISHABLE");
}
function time(value){return new Intl.DateTimeFormat(undefined,{hour:"2-digit",minute:"2-digit"}).format(new Date(value))}
function setRelayStatus(text,kind=""){const el=$("#relayStatus");el.textContent=text;el.dataset.kind=kind}
function setConnected(yes){
  input.disabled=!yes;sendButton.disabled=!yes;
  $("#chatTag").textContent=yes?"LIVE RELAY":"SETUP REQUIRED";
  $("#chatTag").classList.toggle("live",yes);
  input.placeholder=yes?"Type a crew message…":"Connect to write a crew message…";
}
function render(){
  list.innerHTML="";
  if(!messages.length){list.innerHTML='<div class="empty">No crew messages yet.<br><small>Messages from this room will appear here.</small></div>';return}
  for(const item of messages){
    const el=document.createElement("div");el.className="bubble";
    const sender=document.createElement("b");sender.textContent=item.sender;
    const body=document.createElement("span");body.textContent=item.body;
    const stamp=document.createElement("time");stamp.textContent=time(item.created_at);
    el.append(sender,body,stamp);list.append(el);
  }
  list.scrollTop=list.scrollHeight;
}
function append(message){if(!messages.some(item=>item.id===message.id)){messages.push(message);messages=messages.slice(-60);render()}}
async function connect(){
  const sender=$("#displayName").value.trim(), nextRoom=$("#roomCode").value.trim();
  if(sender.length<1||nextRoom.length<4){setRelayStatus("Enter your name and a room code of at least 4 characters.","error");return}
  if(!configured()){setRelayStatus("Relay is not configured yet. Add your project URL and publishable anon key to frequency-config.js.","error");return}
  if(channel){await client.removeChannel(channel);channel=null}
  setConnected(false);setRelayStatus("Connecting to the crew relay…");
  client=window.supabase.createClient(window.FREQUENCY_CONFIG.supabaseUrl,window.FREQUENCY_CONFIG.supabaseAnonKey);
  room=nextRoom;messages=[];render();
  const {data,error}=await client.from("crew_messages").select("id,room_code,sender,body,created_at").eq("room_code",room).order("created_at",{ascending:true}).limit(60);
  if(error){setRelayStatus("Could not load messages: "+error.message,"error");return}
  messages=data||[];render();
  channel=client.channel("crew-messages-"+room).on("postgres_changes",{event:"INSERT",schema:"public",table:"crew_messages",filter:"room_code=eq."+room},payload=>append(payload.new)).subscribe(status=>{
    if(status==="SUBSCRIBED"){setConnected(true);setRelayStatus("Live relay connected. Share this exact room code only with your crew.","ok")}
    else if(status==="CHANNEL_ERROR"||status==="TIMED_OUT"){setConnected(false);setRelayStatus("Relay connection failed. Check the Supabase setup and your internet connection.","error")}
  });
  localStorage.setItem(LOCAL_KEY,JSON.stringify({sender,room}));
}
$("#connectRelay").addEventListener("click",connect);
form.addEventListener("submit",async e=>{
  e.preventDefault();const body=input.value.trim(),sender=$("#displayName").value.trim();
  if(!body||!client||!room)return;
  sendButton.disabled=true;
  const {data,error}=await client.from("crew_messages").insert({room_code:room,sender,body}).select("id,room_code,sender,body,created_at").single();
  sendButton.disabled=false;
  if(error){setRelayStatus("Message was not sent: "+error.message,"error");return}
  append(data);input.value="";input.focus();
});
$("#locate").addEventListener("click",()=>{const out=$("#coords"),note=$("#locationNote");if(!navigator.geolocation){out.textContent="Geolocation unavailable";return}out.textContent="Requesting permission…";navigator.geolocation.getCurrentPosition(pos=>{out.textContent=pos.coords.latitude.toFixed(5)+", "+pos.coords.longitude.toFixed(5);note.textContent="Accuracy about "+Math.round(pos.coords.accuracy)+" m · stored only in this view"},err=>{out.textContent=err.code===1?"Permission denied":"Location unavailable";note.textContent="Allow location access in browser settings and try again."},{enableHighAccuracy:true,timeout:12000,maximumAge:60000})});
function net(){const online=navigator.onLine;$("#networkText").textContent=online?"Internet available":"Offline";$("#net").classList.toggle("online",online)}
addEventListener("online",net);addEventListener("offline",net);net();setConnected(false);render();
const saved=JSON.parse(localStorage.getItem(LOCAL_KEY)||"{}");$("#displayName").value=saved.sender||"";$("#roomCode").value=saved.room||"";
if(!configured())setRelayStatus("Add the public Supabase settings to frequency-config.js, then connect both phones with the same room code.");
if("serviceWorker"in navigator&&location.protocol!=="file:")navigator.serviceWorker.register("./sw.js").catch(()=>{});