(()=>{
"use strict";
const button=document.querySelector("#scanCrew"),dialog=document.querySelector("#scanDialog"),video=document.querySelector("#scanVideo"),notice=document.querySelector("#scanStatus"),close=document.querySelector("#scanClose"),canvas=document.createElement("canvas"),context=canvas.getContext("2d",{willReadFrequently:true});
let stream=null,frame=null,generation=0;
function stop(){generation++;if(frame!==null)cancelAnimationFrame(frame);frame=null;stream?.getTracks().forEach(t=>t.stop());stream=null;video.pause();video.srcObject=null}
function finish(){stop();if(dialog.open)dialog.close()}
function parse(value){
 if(typeof value!=="string"||value.length>4096)throw Error("Not a FREQUENCY crew QR");
 const u=new URL(value);
 if(u.origin!==location.origin||!["/frequency-thailand/","/frequency-thailand/index.html"].includes(u.pathname)||u.username||u.password)throw Error("Not a FREQUENCY crew QR");
 const p=new URLSearchParams(u.hash.slice(1));
 if(p.getAll("invite").length!==1||p.getAll("key").length!==1||[...p.keys()].some(k=>!["invite","key"].includes(k)))throw Error("Not a complete crew QR");
 const invite=p.get("invite"),key=p.get("key");
 if(!/^[a-f0-9]{48}$/.test(invite)||!/^[A-Za-z0-9_-]{43}$/.test(key))throw Error("Not a complete crew QR");
 return {invite,key};
}
async function open(){
 dialog.showModal();notice.textContent="Allow camera access, then point it at the crew QR.";
 const current=++generation;
 try{
  if(!navigator.mediaDevices?.getUserMedia||!context||typeof jsQR!=="function")throw Error("Camera scanning is unavailable. Use your phone camera to open the crew QR instead.");
  const acquired=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
  if(current!==generation||!dialog.open||document.hidden){acquired.getTracks().forEach(t=>t.stop());return}
  stream=acquired;video.srcObject=stream;await video.play();
  if(current!==generation)return;
  function scan(){
   if(current!==generation||!stream)return;
   if(video.readyState>=2&&video.videoWidth&&video.videoHeight){
    const scale=Math.min(1,960/video.videoWidth);canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);
    context.drawImage(video,0,0,canvas.width,canvas.height);
    const image=context.getImageData(0,0,canvas.width,canvas.height);
    const result=jsQR(image.data,image.width,image.height,{inversionAttempts:"attemptBoth"});
    if(result){try{const parsed=parse(result.data);finish();window.frequencyScannedCrew(parsed);return}catch{notice.textContent="That is not a valid crew QR. Try the QR shown by your crew owner."}}
   }
   frame=requestAnimationFrame(scan);
  }
  frame=requestAnimationFrame(scan);
 }catch(error){stop();notice.textContent=error.name==="NotAllowedError"?"Camera permission denied. Allow camera access in your browser settings and try again.":error.message}
}
button.addEventListener("click",open);close.addEventListener("click",finish);
dialog.addEventListener("cancel",()=>stop());dialog.addEventListener("close",stop);
document.addEventListener("visibilitychange",()=>{if(document.hidden&&dialog.open){stop();dialog.close()}});
addEventListener("pagehide",stop);
})();