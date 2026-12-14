import {readFileSync,readdirSync,writeFileSync} from "node:fs"
const tipos={jpg:"image/jpeg",html:"text/html; charset=utf-8",css:"text/css",js:"application/javascript",png:"image/png",woff2:"font/woff2",ttf:"font/ttf",pdf:"application/pdf"}
const archivos={}
for(const f of readdirSync("recursos",{recursive:true})){
 const tipo=tipos[f.split(".").pop()]
 if(tipo)archivos["/"+f]=[tipo,readFileSync("recursos/"+f,"base64")]
}
writeFileSync("worker/index.js",readFileSync("worker/compilado.js","utf8")+"\nglobalThis.recursosWeb="+JSON.stringify(archivos))
