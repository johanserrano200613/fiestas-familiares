// Cada registro se cifra por separado para limitar el uso de memoria en el celular.
export function base64(bytes){
 let valor=""
 for(let i=0;i<bytes.length;i+=8192)valor+=String.fromCharCode(...bytes.subarray(i,i+8192))
 return btoa(valor)
}
export const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
export const utf=s=>new TextEncoder().encode(s)
export async function llave(frase,salt){
 const k=await crypto.subtle.importKey("raw",utf(frase),"PBKDF2",false,["deriveKey"])
 return crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:600000,hash:"SHA-256"},k,{name:"AES-GCM",length:256},false,["encrypt","decrypt"])
}
export async function sellar(k,i,dato){
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const cifrado=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:utf("fiestas1-"+i)},k,utf(JSON.stringify(dato)))
 return base64(iv)+"."+base64(new Uint8Array(cifrado))
}
export async function abrir(k,i,linea){
 const [iv,cuerpo]=linea.split(".")
 const dato=await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes(iv),additionalData:utf("fiestas1-"+i)},k,bytes(cuerpo))
 return JSON.parse(new TextDecoder().decode(dato))
}
