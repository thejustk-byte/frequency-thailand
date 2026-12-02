globalThis.FrequencyAccess=(()=>{
"use strict";
const $=s=>document.querySelector(s);
const cfg=FREQUENCY_CONFIG,client=supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey);
let user=null,owner=false,room="",sending=false;
async function init(){
 const result=await client.auth.getUser();user=result.data?.user||null;
 const verified=!!(user&&!user.is_anonymous&&user.email_confirmed_at);
 owner=false;
 if(verified){const r=await client.rpc("crew_owner");if(r.error)throw new Error("Email access setup is not ready. Please retry shortly.");owner=r.data===true}
 $("#emailSignIn").hidden=verified;$("#emailAddress").hidden=verified;$("#codeForm").hidden=verified;
 $("#authHint").textContent=verified?"Signed in as "+user.email:"Verify your email to continue. The owner must approve it for this crew.";
 $("#accountLabel").textContent=verified?user.email+(owner?" · Owner":" · Member"):"Not signed in";
 $("#createRelay").closest("details").hidden=!owner;
 $("#ownerAccess").hidden=!owner;
 return verified;
}
async function requireUser(){if(!await init())throw new Error("Sign in with your verified email first.");return user}
async function roomChanged(id){room=id;$("#ownerAccess").hidden=!owner;if(owner)await list()}
async function list(){
 const r=await client.rpc("list_crew_approvals",{p_room_id:room});if(r.error)throw r.error;
 const el=$("#approvalList");el.replaceChildren();
 for(const row of r.data){const li=document.createElement("li");li.textContent=row.email;el.append(li)}
 $("#approvalCount").textContent=r.data.length+" of 12 member emails approved";
}
$("#emailSignIn").addEventListener("click",async()=>{
 if(sending)return;const email=$("#emailAddress").value.trim();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){$("#authHint").textContent="Enter a valid email address.";return}
 sending=true;$("#emailSignIn").disabled=true;
 try{
  FrequencyAccess.beforeEmail?.();
  const r=await client.auth.signInWithOtp({email});
  if(r.error)throw r.error;
  $("#codeForm").hidden=false;$("#emailCode").value="";$("#emailCode").focus();$("#authHint").textContent="Enter the code from your email here. Keep this page open.";
 }catch(error){$("#authHint").textContent="Email could not be sent: "+error.message}
 finally{sending=false;$("#emailSignIn").disabled=false}
});
$("#codeForm").addEventListener("submit",async event=>{
 event.preventDefault();if(sending)return;
 const email=$("#emailAddress").value.trim(),token=$("#emailCode").value.trim();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!/^[0-9]{6,10}$/.test(token)){$("#authHint").textContent="Enter your email and the complete code from the newest email.";return}
 sending=true;$("#verifyCode").disabled=true;
 try{
  const result=await client.auth.verifyOtp({email,token,type:"email"});
  if(result.error)throw result.error;
  $("#emailCode").value="";
  if(!await init())throw new Error("Email verification did not finish. Please try again.");
  $("#authHint").textContent="Email verified. Enter your name and tap Join crew.";
  FrequencyAccess.afterVerify?.();
 }catch(error){$("#authHint").textContent="Could not verify the code: "+error.message}
 finally{sending=false;$("#verifyCode").disabled=false}
});
$("#approvalForm").addEventListener("submit",async event=>{
 event.preventDefault();const button=event.currentTarget.querySelector("button");if(!owner||!room)return;button.disabled=true;
 try{const r=await client.rpc("approve_crew_email",{p_room_id:room,p_email:$("#approvalEmail").value.trim()});if(r.error)throw r.error;$("#approvalEmail").value="";await list();$("#approvalStatus").textContent="Email approved. Privately share this crew’s QR; the member must verify that email. No email was automatically sent."}
 catch(error){$("#approvalStatus").textContent=error.message}
 finally{button.disabled=false}
});
return {client,init,requireUser,roomChanged,beforeEmail:null,afterVerify:null};
})();