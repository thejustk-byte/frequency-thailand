globalThis.FrequencyPresence = class {
 constructor({client,key,room,name}){
  Object.assign(this,{client,key,room,name});this.rows=new Map();this.live=true;this.syncing=false;
  const storageKey="frequency-presence-"+room;
  this.id=sessionStorage.getItem(storageKey)||crypto.randomUUID();sessionStorage.setItem(storageKey,this.id);
  this.onVisibility=()=>this.beat();this.onOnline=()=>{this.beat();this.load()};this.onOffline=()=>this.render();
 }
 static state(row,now=Date.now()){
  const age=now-new Date(row.seen_at).getTime();
  if(!Number.isFinite(age)||age>90000)return "lost";
  return row.activity==="away"||age>45000?"away":"online";
 }
 async start(){
  const session=await this.client.auth.getSession();this.user=session.data.session.user.id;
  this.envelope=await FrequencyCrypto.seal(this.key,{name:this.name},"presence",this.room,this.room,this.id);
  document.addEventListener("visibilitychange",this.onVisibility);addEventListener("online",this.onOnline);addEventListener("offline",this.onOffline);
  this.channel=this.client.channel("crew-presence-"+this.id)
   .on("postgres_changes",{event:"*",schema:"public",table:"crew_presence",filter:"room_id=eq."+this.room},event=>{if(event.new?.id)this.accept(event.new)})
   .subscribe(state=>{if(state==="SUBSCRIBED"){this.beat();this.load()}});
  await this.beat();await this.load();
  this.timer=setInterval(()=>this.beat(),15000);this.refresh=setInterval(()=>{this.render();if(navigator.onLine)this.load()},15000);
 }
 async accept(row){
  try{const value=await FrequencyCrypto.open(this.key,{...row,topic_id:row.room_id},"presence");
   if(typeof value.name!=="string"||!this.live)return;
   const old=this.rows.get(row.id);if(!old||row.seen_at>=old.seen_at)this.rows.set(row.id,{...row,name:value.name});
   this.render();
  }catch{}
 }
 async beat(){
  if(!this.live||this.syncing||!navigator.onLine)return;this.syncing=true;
  try{const result=await this.client.from("crew_presence").upsert({id:this.id,room_id:this.room,user_id:this.user,activity:document.hidden?"away":"online",...this.envelope}).select().single();
   if(result.error)throw result.error;await this.accept(result.data);
  }catch{$("#presenceNote").textContent="Member status unavailable. Messages may still work."}
  finally{this.syncing=false}
 }
 async load(){
  if(!this.live)return;const result=await this.client.from("crew_presence").select("*").eq("room_id",this.room);
  if(!result.error)await Promise.all(result.data.map(row=>this.accept(row)));
 }
 render(){
  if(!this.live)return;
  const members=new Map(),rank={online:0,away:1,lost:2};
  for(const row of this.rows.values()){
   const state=row.user_id===this.user&&!navigator.onLine?"lost":FrequencyPresence.state(row);
   const old=members.get(row.user_id);
   if(!old||rank[state]<rank[old.state]||(state===old.state&&row.seen_at>old.seen_at))members.set(row.user_id,{...row,state});
  }
  const target=$("#memberList");target.replaceChildren();
  const labels={online:"Online",away:"Away",lost:"Connection lost"};
  const sorted=[...members.values()].sort((a,b)=>rank[a.state]-rank[b.state]||a.name.localeCompare(b.name));
  for(const member of sorted){
   const item=document.createElement("li");item.className="member";
   const dot=document.createElement("span");dot.className="presence-dot "+member.state;dot.setAttribute("aria-hidden","true");
   const name=document.createElement("span");name.textContent=member.name+(member.user_id===this.user?" (you)":"");
   const state=document.createElement("small");state.textContent=labels[member.state];item.append(dot,name,state);target.append(item);
  }
  $("#memberCount").textContent=sorted.filter(m=>m.state==="online").length+" online · "+sorted.length+" seen";
  $("#presenceNote").textContent="Green: app active · Amber: away · Red: connection lost (about 90 seconds without updates). Not a location indicator.";
 }
 stop(){
  this.live=false;clearInterval(this.timer);clearInterval(this.refresh);
  document.removeEventListener("visibilitychange",this.onVisibility);removeEventListener("online",this.onOnline);removeEventListener("offline",this.onOffline);
  if(this.channel)this.client.removeChannel(this.channel);
 }
};
