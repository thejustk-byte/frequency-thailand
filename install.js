(()=>{
"use strict";
const $=s=>document.querySelector(s);
const standalone=matchMedia("(display-mode: standalone)");
const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
const android=/Android/i.test(navigator.userAgent);
let pending=null,busy=false,lastFocus=null,installed=standalone.matches||navigator.standalone===true;
const offer=$("#installOffer"),dialog=$("#installDialog"),action=$("#installAction"),note=$("#installStatus");
function refresh(){
 offer.hidden=installed||sessionStorage.getItem("frequency-install-later")==="1";
 $("#installSettings").hidden=installed;
 $("#installedNote").hidden=!installed;
 action.hidden=installed||!pending;action.disabled=busy;
 $("#installSteps").textContent=installed?"FREQUENCY is installed. Open it from your Home Screen.":ios?"On iPhone or iPad: open this page in Safari, tap Share (or More, then Share), choose Add to Home Screen, leave Open as Web App enabled if shown, then tap Add.":android?"On Android: use Install now when available. Otherwise open this page in Chrome, open the browser menu, and choose Install app or Add to Home screen.":"Use Install now when available, or your browser’s Install app option. On a phone, open the crew invitation in Safari (iPhone) or Chrome (Android).";
}
function open(){lastFocus=document.activeElement;refresh();note.textContent="Installation adds a Home Screen icon and opens FREQUENCY without the browser toolbar. It does not enable background voice.";if(!dialog.open)dialog.showModal()}
function close(){dialog.close();lastFocus?.focus()}
addEventListener("beforeinstallprompt",event=>{event.preventDefault();pending=event;refresh()});
addEventListener("appinstalled",()=>{pending=null;installed=true;note.textContent="Installed. Open FREQUENCY from your Home Screen.";refresh()});
standalone.addEventListener("change",()=>{installed=standalone.matches||navigator.standalone===true;refresh()});
$("#installOpen").addEventListener("click",open);$("#installSettings").addEventListener("click",open);
$("#installLater").addEventListener("click",()=>{sessionStorage.setItem("frequency-install-later","1");offer.hidden=true});
$("#installClose").addEventListener("click",close);
dialog.addEventListener("cancel",()=>{lastFocus?.focus()});
action.addEventListener("click",async()=>{
 if(!pending||busy)return;const event=pending;pending=null;busy=true;action.disabled=true;
 try{await event.prompt();const choice=await event.userChoice;note.textContent=choice.outcome==="accepted"?"Installation requested. Finish the browser’s installation steps, then open the Home Screen icon.":"Not installed. You can try again from your browser’s menu."}
 catch{note.textContent="The browser could not show installation. Follow the instructions above."}
 finally{busy=false;refresh()}
});
refresh();
})();