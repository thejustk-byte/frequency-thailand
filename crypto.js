/* AES-256-GCM envelope v1. Keys stay on device or in the invite URL fragment. */
globalThis.FrequencyCrypto = (() => {
 const enc=new TextEncoder(),dec=new TextDecoder();
 function b64(bytes){return btoa(String.fromCharCode(...new Uint8Array(bytes)))}
 function bytes(text){return Uint8Array.from(atob(text),c=>c.charCodeAt(0))}
 function newSecret(length=32){return b64(crypto.getRandomValues(new Uint8Array(length))).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"")}
 async function key(secret){
  if(!/^[A-Za-z0-9_-]{43}$/.test(secret||""))throw new Error("Invalid crew encryption key. Open the complete encrypted QR invitation.");
  const raw=bytes(secret.replaceAll("-","+").replaceAll("_","/")+"=");
  return crypto.subtle.importKey("raw",raw,{name:"AES-GCM"},false,["encrypt","decrypt"]);
 }
 function aad(kind,room,topic,id){return enc.encode(JSON.stringify(["frequency",1,kind,room,topic,id]))}
 async function seal(key,value,kind,room,topic,id){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:aad(kind,room,topic,id),tagLength:128},key,enc.encode(JSON.stringify(value)));
  return {iv:b64(iv),ciphertext:b64(ciphertext),version:1};
 }
 async function open(key,row,kind){
  if(row.version!==1)throw new Error("Unsupported encrypted message version");
  const iv=bytes(row.iv);if(iv.length!==12)throw new Error("Invalid encrypted envelope");
  const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv,additionalData:aad(kind,row.room_id,kind==="topic"?row.id:row.topic_id,row.id),tagLength:128},key,bytes(row.ciphertext));
  return JSON.parse(dec.decode(plain));
 }
 return {newSecret,key,seal,open};
})();
