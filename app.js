const $=s=>document.querySelector(s);
const LOCAL_KEY="frequency-relay-profile-v2";
const list=$("#messages"), form=$("#messageForm"), input=$("#messageInput"), sendButton=form.querySelector("button");
let client=null, channel=null, roomId="", messages=[];
const invitedCode = new URLSearchParams(location.hash.slice(1)).get("invite");
function inviteUrl(code){return location.origin+location.pathname+"?build=5#invite="+encodeURIComponent(code)}
function showInvite(code){const box=$("#invitePanel");box.hidden=false;const url=inviteUrl(code);$("#inviteLink").href=url;$("#inviteLink").textContent="Open crew invitation";const target=$("#inviteQr");target.innerHTML="";if(window.QRCode)new QRCode(target,{text:url,width:256,height:256,correctLevel:QRCode.CorrectLevel.M});else target.textContent="QR unavailable. Use the invitation link below.";}
function randomCode(){return Array.from(crypto.getRandomValues(new Uint8Array(24)),v=>v.toString(16).padStart(2,"0")).join("")}

function configured(){const c=window.FREQUENCY_CONFIG;return c&&c.supabaseUrl&&c.supabaseAnonKey&&!c.supabaseUrl.includes("YOUR-PROJECT")&&!c.supabaseAnonKey.includes("YOUR-PUBLISHABLE")}
function time(value){return new Intl.DateTimeFormat(undefined,{hour:"2-digit",minute:"2-digit"}).format(new Date(value))}
function setRelayStatus(text,kind=""){const el=$("#relayStatus");el.textContent=text;el.dataset.kind=kind}
function setConnected(yes){input.disabled=!yes;sendButton.disabled=!yes;$("#chatTag").textContent=yes?"LIVE RELAY":"SETUP REQUIRED";$("#chatTag").classList.toggle("live",yes);input.placeholder=yes?"Type a crew message…":"Connect to write a crew message…"}
function render(){list.innerHTML="";if(!messages.length){list.innerHTML='<div class="empty">No crew messages yet.<br><small>Messages from this room will appear here.</small></div>';return}for(const item of messages){const el=document.createElement("div");el.className="bubble";const sender=document.createElement("b");sender.textContent=item.sender;const body=document.createElement("span");body.textContent=item.body;const stamp=document.createElement("time");stamp.textContent=time(item.created_at);el.append(sender,body,stamp);list.append(el)}list.scrollTop=list.scrollHeight}
function append(message){if(!messages.some(item=>item.id===message.id)){messages.push(message);messages=messages.slice(-60);render()}}
async function readyClient(){
  if(!configured())throw new Error("Relay is not configured yet.");
  if(!client)client=window.supabase.createClient(window.FREQUENCY_CONFIG.supabaseUrl,window.FREQUENCY_CONFIG.supabaseAnonKey);
  const {data:{session}}=await client.auth.getSession();
  if(!session){const {error}=await client.auth.signInAnonymously();if(error)throw error}
}
async function enterRoom(mode){
  const sender=$("#displayName").value.trim(), code=mode==="create"?randomCode():$("#roomCode").value.trim();
  if(mode==="create")$("#roomCode").value=code;
  if(!sender||code.length<8){setRelayStatus("Enter your name and a room code of at least 8 characters.","error");return}
  try{
    if(channel){await client.removeChannel(channel);channel=null}
    setConnected(false);setRelayStatus(mode==="create"?"Creating private crew room…":"Connecting to private crew room…");
    await readyClient();
    const {data,error}=await client.rpc(mode==="create"?"create_crew_room":"join_crew_room",{p_invite_code:code});
    if(error)throw error;
    roomId=data;messages=[];render();showInvite(code);
    const history=await client.from("crew_messages_secure").select("id,room_id,sender,body,created_at").eq("room_id",roomId).order("created_at",{ascending:false}).limit(60);
    if(history.error)throw history.error;
    messages=(history.data||[]).reverse();render();
    channel=client.channel("crew-messages-"+roomId).on("postgres_changes",{event:"INSERT",schema:"public",table:"crew_messages_secure",filter:"room_id=eq."+roomId},payload=>append(payload.new)).subscribe(status=>{
      if(status==="SUBSCRIBED"){setConnected(true);setRelayStatus("Private room connected. Only invited room members can read or send messages.","ok")}
      else if(status==="CHANNEL_ERROR"||status==="TIMED_OUT"){setConnected(false);setRelayStatus("Relay connection failed. Check the Supabase setup and your internet connection.","error")}
    });
    localStorage.setItem(LOCAL_KEY,JSON.stringify({sender,code}));
  }catch(error){setConnected(false);setRelayStatus(error.message==="Room not found"?"Room not found. Ask a crew member to create it first.":error.message||"Could not connect to the private room.","error")}
}
$("#createRelay").addEventListener("click",()=>enterRoom("create"));
$("#connectRelay").addEventListener("click",()=>enterRoom("join"));
form.addEventListener("submit",async e=>{e.preventDefault();const body=input.value.trim(),sender=$("#displayName").value.trim();if(!body||!client||!roomId)return;sendButton.disabled=true;const {data,error}=await client.from("crew_messages_secure").insert({room_id:roomId,sender,body}).select("id,room_id,sender,body,created_at").single();sendButton.disabled=false;if(error){setRelayStatus("Message was not sent: "+error.message,"error");return}append(data);input.value="";input.focus()});
$("#locate").addEventListener("click",()=>{const out=$("#coords"),note=$("#locationNote");if(!navigator.geolocation){out.textContent="Geolocation unavailable";return}out.textContent="Requesting permission…";navigator.geolocation.getCurrentPosition(pos=>{out.textContent=pos.coords.latitude.toFixed(5)+", "+pos.coords.longitude.toFixed(5);note.textContent="Accuracy about "+Math.round(pos.coords.accuracy)+" m · stored only in this view"},err=>{out.textContent=err.code===1?"Permission denied":"Location unavailable";note.textContent="Allow location access in browser settings and try again."},{enableHighAccuracy:true,timeout:12000,maximumAge:60000})});
function net(){const online=navigator.onLine;$("#networkText").textContent=online?"Internet available":"Offline";$("#net").classList.toggle("online",online)}
addEventListener("online",net);addEventListener("offline",net);net();setConnected(false);render();const saved=JSON.parse(localStorage.getItem(LOCAL_KEY)||"{}");$("#displayName").value=saved.sender||"";$("#roomCode").value=invitedCode||saved.code||"";if(invitedCode){$("#createRelay").hidden=true;setRelayStatus("Invitation received. Enter your name and tap Join crew. Maximum 13 devices.");}if(!configured())setRelayStatus("Add the public Supabase settings to frequency-config.js, then create or join a room.");if("serviceWorker"in navigator&&location.protocol!=="file:")navigator.serviceWorker.register("./sw.js").catch(()=>{});
$("#copyInvite").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(inviteUrl($("#roomCode").value.trim()));setRelayStatus("Invitation link copied.","ok")}catch{setRelayStatus("Open the invitation link below and copy its address.")}});
