globalThis.FrequencyAccess=(()=>{
"use strict";
const $=s=>document.querySelector(s);
const cfg=FREQUENCY_CONFIG,client=supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey,{auth:{experimental:{passkey:true}}});
let user=null,owner=false,room="",sending=false;
async function init(){
 const result=await client.auth.getUser();user=result.data?.user||null;
 const verified=!!(user&&!user.is_anonymous&&user.email_confirmed_at);
 owner=false;
 if(verified){const r=await client.rpc("crew_owner");if(r.error)throw new Error("Email access setup is not ready. Please retry shortly.");owner=r.data===true}
 $("#emailSignIn").hidden=verified;$("#emailAddress").hidden=verified;
 $("#authHint").textContent=verified?"Signed in as "+user.email:"Verify your email to continue. The owner must approve it for this crew.";
 $("#accountLabel").textContent=verified?user.email+(owner?" · Owner":" · Member"):"Not signed in";
 $("#createRelay").closest("details").hidden=!owner;
 $("#ownerAccess").hidden=!owner;
 $("#ownerPasskey").hidden=!owner;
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
$("#registerPasskey").addEventListener("click",async()=>{
 const button=$("#registerPasskey"),note=$("#passkeyStatus");button.disabled=true;
 try{
  if(!owner)throw new Error("Sign in as the verified owner first.");
  if(!window.isSecureContext || !window.PublicKeyCredential)throw new Error("Passkeys require HTTPS and a supported browser.");
  if(typeof client.auth.registerPasskey!=="function")throw new Error("Passkeys are not available in this app version.");
  const result=await client.auth.registerPasskey();if(result.error)throw result.error;
  if(!result.data?.id)throw new Error("Registration was not confirmed.");
  note.textContent="Passkey registered. This does not yet restrict admin actions; passkeys may sync to other devices.";
 }catch(error){note.textContent="Could not register passkey: "+error.message}
 finally{button.disabled=false}
});
$("#passkeySignIn").addEventListener("click",async()=>{
 const button=$("#passkeySignIn");button.disabled=true;
 try{
  if(typeof client.auth.signInWithPasskey!=="function")throw new Error("Passkeys are not available in this app version.");
  const result=await client.auth.signInWithPasskey();if(result.error)throw result.error;
  const check=await client.rpc("crew_owner");
  if(check.error||check.data!==true){await client.auth.signOut();throw new Error("That passkey does not belong to the crew owner.")}
  location.reload();
 }catch(error){$("#authHint").textContent="Passkey sign-in failed: "+error.message;button.disabled=false}
});
$("#emailSignIn").addEventListener("click",async()=>{
 if(sending)return;const email=$("#emailAddress").value.trim();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){$("#authHint").textContent="Enter a valid email address.";return}
 sending=true;$("#emailSignIn").disabled=true;
 try{
  FrequencyAccess.beforeEmail?.();
  const r=await client.auth.signInWithOtp({email,options:{emailRedirectTo:location.origin+"/frequency-thailand/index.html"}});
  if(r.error)throw r.error;
  $("#authHint").textContent="Check your email and open the newest sign-in link on this device, then return here. Approval and the private crew invitation are still required.";
 }catch(error){$("#authHint").textContent="Email could not be sent: "+error.message}
 finally{sending=false;$("#emailSignIn").disabled=false}
});
$("#approvalForm").addEventListener("submit",async event=>{
 event.preventDefault();const button=event.currentTarget.querySelector("button");if(!owner||!room)return;button.disabled=true;
 try{const r=await client.rpc("approve_crew_email",{p_room_id:room,p_email:$("#approvalEmail").value.trim()});if(r.error)throw r.error;$("#approvalEmail").value="";await list();$("#approvalStatus").textContent="Email approved. Privately share this crew’s QR; the member must verify that email. No email was automatically sent."}
 catch(error){$("#approvalStatus").textContent=error.message}
 finally{button.disabled=false}
});
return {client,init,requireUser,roomChanged,beforeEmail:null};
})();
