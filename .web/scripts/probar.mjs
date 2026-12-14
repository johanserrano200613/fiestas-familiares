import {DatabaseSync} from "node:sqlite"
import {readFileSync} from "node:fs"
import assert from "node:assert/strict"
import {createHash} from "node:crypto"
import {llaves} from "../worker/llaves.js"
let fuente=readFileSync("worker/index.js","utf8");for(const [h,id] of Object.entries(llaves))fuente=fuente.replace(new RegExp('"?'+h+'"?'),JSON.stringify(createHash("sha256").update("test-"+id).digest("hex")));const worker=(await import("data:text/javascript;base64,"+Buffer.from(fuente).toString("base64"))).default
const db=new DatabaseSync(":memory:")
for(const n of ["0000_cotizaciones","0001_entornos"])db.exec(readFileSync("drizzle/"+n+".sql","utf8"))
const DB={prepare(sql){return {bind(...a){const q=db.prepare(sql);return {run:()=>({meta:q.run(...a)}),first:()=>{const x=q.get(...a);if(x)for(const k of Object.keys(x))if(x[k] instanceof Uint8Array)x[k]=Array.from(x[k]);return x}}}}},batch:items=>items.map(i=>i.run())}
const origin="https://prueba.test"
const pedir=async(ruta,token,d)=>worker.fetch(new Request(origin+"/api/"+ruta,{method:d?"POST":"GET",headers:{"CF-Connecting-IP":token===a?"192.0.2.1":token===b?"192.0.2.2":"192.0.2.3",authorization:"Bearer "+token,origin,"content-type":"application/json"},body:d?JSON.stringify(d):undefined}),{DB})
const [a,b]=["test-hermana","test-tia"]
assert.equal((await pedir("tia",a)).status,403)
assert.equal((await pedir("hermana","")).status,403)
const emitir={revision:0,tipo:"emitir",operacion:"whatsapp",cliente:"Privado",telefono:"573001234567",descuento:100,anticipo:1000,vigencia:"2099-01-01",fechaEvento:"2099-01-02T10:00",lineas:[{servicioId:null,descripcion:"Decoración",incluye:"Mesa",cantidad:2,unidad:"evento",precioCobrado:2000}]}
const estado=async(ruta,token,d)=>{const r=await pedir(ruta,token,d);const v=await r.json();assert.equal(r.status,200,JSON.stringify(v.error));return v}
const x=await estado("hermana",a,emitir)
const codigo=x.lista[0].codigo
assert.equal((await pedir("tia/"+codigo,b)).status,404)
const vista=await estado("c/"+codigo)
assert.equal(vista.total,3900)
assert(!JSON.stringify(vista).includes("Privado"))
const pdf=await (await pedir("c/"+codigo+"?pdf")).arrayBuffer()
assert.equal(Buffer.from(pdf).toString("ascii",0,5),"%PDF-")
assert.deepEqual(await (await pedir("c/"+codigo+"?pdf")).arrayBuffer(),pdf)
console.log("OK PDF",pdf.byteLength)
assert.equal((await pedir("hermana",a,emitir)).status,400)
const u=await estado("hermana",a,{tipo:"enviada",codigo,revision:1})
assert(u.lista[0].enviada)
const u2=await estado("hermana",a,{tipo:"aceptar",codigo,revision:2})
assert.equal(u2.historial.length,1)
const u3=await estado("hermana",a,{...emitir,revision:3,origen:codigo})
const v2=u3.lista[0]
assert.equal(v2.version,2)
await estado("hermana",a,{tipo:"enviada",codigo:v2.codigo,revision:4})
assert.equal((await pedir("hermana",a,{tipo:"aceptar",codigo:v2.codigo,revision:5})).status,400)
await estado("hermana",a,{tipo:"aceptar",codigo:v2.codigo,reemplaza:codigo,revision:5})
await estado("hermana",a,{tipo:"revocar",codigo,revision:6})
assert.equal((await pedir("c/"+codigo)).status,404)
const ver=db.prepare("SELECT verificador FROM versiones WHERE codigo=?").get(codigo).verificador
assert.equal((await pedir("verificar/"+ver+"?pdf")).status,404)
assert.equal((await estado("verificar/"+ver)).estado,"Enlace retirado")
const tia=await estado("tia",b,{tipo:"personal",revision:0,nombre:"Luces"})
const persona=tia.personal[0]
const t=await estado("tia",b,{...emitir,revision:1})
const ct=t.lista[0].codigo
const operar=(tipo,revision,otros={})=>estado("tia",b,{tipo,revision,codigo:ct,...otros})
await operar("enviada",2)
await operar("aceptar",3)
await operar("solicitar",4,{asignados:[[persona.id]]})
const buzon=await estado("tareas",persona.clave)
assert.equal(buzon.tareas.length,1)
assert(!JSON.stringify(buzon).includes("Privado"))
assert.equal((await pedir("tia",persona.clave)).status,403)
assert.equal((await pedir("tia",b,{tipo:"confirmar",revision:5,codigo:ct,monto:1000,metodo:"Efectivo"})).status,400)
await estado("tareas",persona.clave,{tarea:buzon.tareas[0].tarea,respuesta:"Aceptada"})
const final=await operar("confirmar",6,{monto:1000,metodo:"Efectivo"})
assert(final.reservas[0].confirmada)
console.log("OK: aislamiento, versiones, revocación, permisos, confirmación y PDF")
const nuevo="renovacion-de-prueba"
await estado("hermana",a,{tipo:"renovar",revision:7,huella:createHash("sha256").update(nuevo).digest("hex")})
assert.equal((await pedir("hermana",a)).status,403)
assert.equal((await pedir("hermana",nuevo)).status,200)
assert.equal((await pedir("tia",nuevo)).status,403)
console.log("OK: cambio de enlace sin PIN")
import {comercial,duplicar} from "../fuente/comercial.mjs"
assert.deepEqual(x.catalogo.map(s=>s.precioBase),[30000,45000,18000,20000,35000,12000,18000,35000,48000,80000,300000])
assert(!tia.catalogo.some(s=>s.encapsulado))
assert.equal(x.catalogo.at(-1).desde,true)
const lineas=duplicar(x,{lineas:[{servicioId:101,cantidad:2,precioCobrado:1,cliente:"Privado"},{servicioId:111,cantidad:1}]})
assert.equal(lineas[1].precioCobrado,"")
assert.equal(lineas[0].precioCobrado,30000)
assert(!JSON.stringify(lineas).includes("Privado"))
const real={...emitir,lineas:lineas.slice(0,1),revision:8}
const r1=(await estado("hermana",nuevo,real)).lista[0]
const r2=(await estado("hermana",nuevo,{...real,origen:r1.codigo,revision:9})).lista[0]
const aceptar=m=>({grupo:m.grupo,version:m.version,total:m.total,confirmo:true})
assert.equal((await pedir("c/"+r1.codigo,"",aceptar(r1))).status,400)
const url="c/"+r2.codigo
assert((await estado(url)).disponible)
assert.equal((await pedir(url,"",{...aceptar(r2),total:0})).status,400)
assert.equal((await pedir("verificar/"+ver,"",aceptar(r2))).status,405)
const enviada=await estado("hermana",nuevo,{tipo:"enviada",codigo:r2.codigo,revision:10})
assert.equal(comercial(enviada).pendientes.length,1)
assert.equal(comercial(enviada).servicios[0].recomendado,true)
for(let i=0;i<2;i++)assert.deepEqual(await estado(url,"",aceptar(r2)),{ok:true})
const aceptada=await estado("hermana",nuevo)
assert.equal(aceptada.historial.filter(h=>h.grupo===r2.grupo).length,1)
assert.equal(comercial(aceptada).pendientes.length,0)
assert.equal(aceptada.catalogo.length,11)
const vieja=(await estado("hermana",nuevo,{...real,revision:12,vigencia:"2000-01-01"})).lista[0]
assert.equal((await pedir("c/"+vieja.codigo,"",aceptar(vieja))).status,400)
console.log("OK catálogo, duplicación, seguimiento y aceptación pública")
assert(x.catalogo.every(s=>s.incluye.trim() && s.incluye!==s.nombre))
const personalizado={...lineas[0],incluye:"Globos rosa y oro",precioCobrado:6250000}
const prueba=await estado("hermana",nuevo,{...real,revision:13,descuento:0,lineas:[personalizado]})
assert.equal(prueba.lista[0].total,12500000)
assert.equal(prueba.catalogo.find(s=>s.id===101).precioBase,30000)
const detalle=await estado("hermana/"+prueba.lista[0].codigo,nuevo)
assert.equal(detalle.lineas[0].incluye,personalizado.incluye)
assert.equal(detalle.lineas[0].precioBase,30000)
console.log("OK descripción y precio personalizados sin alterar catálogo")
const abono={tipo:"movimiento",codigo:r2.codigo,revision:14,clase:"cobro",persona:"Prueba",metodo:"Efectivo",monto:30000,fecha:"2025-01-01"}
const conPago=await estado("hermana",nuevo,abono)
assert.equal(conPago.lista.find(m=>m.codigo===r2.codigo).movimientos.length,1)
assert.equal((await pedir("hermana",nuevo,abono)).status,400)
assert.equal((await pedir("hermana",nuevo,{...abono,revision:15})).status,400)
const ultima=await estado("hermana",nuevo,{...abono,revision:15,clase:"devolucion",monto:10000})
assert.equal(ultima.lista.find(m=>m.codigo===r2.codigo).movimientos.length,2)
assert.equal((await pedir("tia/"+r2.codigo+"?copia=1",b)).status,404)
assert(!JSON.stringify(await estado("c/"+r2.codigo)).includes("movimientos"))
console.log("OK abonos, devolución, revisión y privacidad")
import {base64,llave,sellar} from "../fuente/cifrado.mjs"
import {mkdtempSync,writeFileSync,rmSync} from "node:fs"
import {tmpdir} from "node:os"
import {execFileSync} from "node:child_process"
const tmp=mkdtempSync(tmpdir()+"/copia-")
try{
 const frase=crypto.randomUUID(),salt=crypto.getRandomValues(new Uint8Array(16)),k=await llave(frase,salt)
 const partes=["fiestas1 "+base64(salt),await sellar(k,0,{sitio:"hermana",e:ultima})]
 for(const m of ultima.lista){
  const prefijo="hermana/"+m.codigo
  const fila=await estado(prefijo+"?copia=1",nuevo)
  for(const campo of ["pdf","interno"])fila[campo]=base64(new Uint8Array(await (await pedir(prefijo+"?original="+campo,nuevo)).arrayBuffer()))
  partes.push(await sellar(k,partes.length-1,fila))
 }
 writeFileSync(tmp+"/prueba",partes.join("\n"))
 const restaurar=input=>execFileSync(process.execPath,["scripts/restaurar.mjs",tmp+"/prueba",tmp+"/resultado"],{input,stdio:"pipe"})
 assert.throws(()=>restaurar("incorrecta"))
 restaurar(frase)
 const vuelta=new DatabaseSync(tmp+"/resultado")
 assert.equal(vuelta.prepare("SELECT count(*) n FROM versiones").get().n,ultima.lista.length)
 assert.deepEqual(JSON.parse(vuelta.prepare("SELECT estado FROM negocios").get().estado),ultima)
 vuelta.close()
 console.log("OK copia cifrada, contraseña errónea, restauración y SHA-256 de ambos PDF")
}finally{rmSync(tmp,{recursive:true,force:true})}
import {colision,pagado} from "../fuente/operacion.mjs"
const tramo={...final.reservas[0],inicio:"2099-01-02T09:00",fin:"2099-01-02T12:00"}
const tarde={...tramo,inicio:"2099-01-02T12:30",fin:"2099-01-02T16:00"}
assert(!colision(tramo,tarde))
assert(colision({...tramo,traslado:31},tarde))
assert(colision(tramo,final.reservas[0]))
assert(colision({...tramo,equipos:["luz"]},{...tramo,personas:[],equipos:["luz"]}))
const pago={personaId:persona.id,registra:"Prueba",metodo:"Efectivo",monto:900,acordado:1200}
const parcial=await operar("pagoEquipo",7,pago)
assert.equal(pagado(parcial.reservas[0].personas[0]),900)
assert.equal((await pedir("tia",b,{...pago,revision:8,tipo:"pagoEquipo",codigo:ct})).status,400)
const corregido=await operar("pagoEquipo",8,{...pago,monto:100,reversa:true})
assert.equal(pagado(corregido.reservas[0].personas[0]),800)
const tareaPrivada=await estado("tareas",persona.clave)
assert(!JSON.stringify(tareaPrivada).includes("acordado"))
assert(!JSON.stringify(tareaPrivada).includes("pagos"))
const dia=new Date(Date.now()-5*3600000).toISOString().slice(0,10)
const copia=await estado("tia/historial?fecha="+dia,b)
assert.equal(copia.revision,9)
assert.equal((await pedir("tia/historial?fecha="+dia,nuevo)).status,403)
console.log("OK franjas, traslados, pago parcial, reversión, privacidad e historial")
import {respaldo,fecha as diaLocal} from "../pc/respaldo.mjs"
import {proximo} from "../worker/enlaces.mjs"
const secreto=crypto.randomUUID().replaceAll("-","").repeat(2)
const firma=x=>createHash("sha256").update(x).digest("hex")
const rutaAgenda="agenda/"+secreto+".ics"
assert.equal((await pedir(rutaAgenda)).status,404)
await operar("conexion",9,{servicio:"agenda",clave:firma(secreto)})
const ics=await (await pedir(rutaAgenda)).text()
assert(ics.includes("BEGIN:VEVENT")&&ics.includes("DTSTART;VALUE=DATE:20990102"))
for(const privado of ["Privado","573001234567",ct,persona.clave,"Efectivo"])assert(!ics.includes(privado))
await operar("conexion",10,{servicio:"agenda",clave:null})
assert.equal((await pedir(rutaAgenda)).status,404)
const llavePC=crypto.randomUUID()
await operar("conexion",11,{servicio:"puente",clave:firma(llavePC)})
assert.equal((await pedir("tia",llavePC,{tipo:"renovar",revision:12,huella:firma(llavePC)})).status,403)
assert.equal((await pedir("hermana?respaldo=1",llavePC)).status,403)
assert.equal((await pedir("tia",b,{...emitir,revision:12,lineas:[{...emitir.lineas[0],servicioId:1,precioBase:450000}]})).status,400)
await operar("celular",12,{id:persona.id,celular:"573001234567",permiso:true})
const otra=await estado("tia",b,{...emitir,revision:13,fechaEvento:"2099-02-03T12:00"})
const segunda=otra.lista[0].codigo
await operar("enviada",14,{codigo:segunda})
await operar("aceptar",15,{codigo:segunda})
const creada=await operar("solicitar",16,{codigo:segunda,avisar:true,asignados:[[persona.id]]})
assert(!proximo({...creada,personal:[{...creada.personal[0],permiso:false}]},Date.now()))
const reservar=()=>estado("puente",llavePC,{tipo:"tomar"})
const orden=await reservar()
assert.equal(orden.numero,"573001234567")
assert(!orden.texto.includes("Privado"))
assert.equal((await reservar()).pendiente,false)
await estado("puente",llavePC,{tipo:"resultado",lote:orden.lote,estado:"enviado"})
assert.equal((await reservar()).pendiente,false)
const carpeta=mkdtempSync(tmpdir()+"/serranos-auto-")
try{
 const leer=async(ruta,bin)=>{
  const r=await pedir("tia"+ruta+(ruta.includes("?")?"&":"?")+"respaldo=1",llavePC)
  assert.equal(r.status,200)
  return bin?r.arrayBuffer():r.json()
 }
 const clave=crypto.randomUUID()
 await respaldo(leer,carpeta,clave)
 await respaldo(()=>{throw Error("No debe repetir")},carpeta,clave)
 assert(readFileSync(carpeta+"/serranos-"+diaLocal()+".fiestas","utf8").startsWith("fiestas1 "))
}finally{rmSync(carpeta,{recursive:true,force:true})}
console.log("OK agenda revocable, equipo autorizado, no duplicación, respaldo diario y restauración")
import {diario} from "../worker/asistente.mjs"
const reloj=Date.now; Date.now=()=>reloj()+120000 // Simula otra ventana de solicitudes.
const admin="573009999999",empleado="573001234567"
const hablar=async(texto,numero=admin,id=crypto.randomUUID())=>(await estado("puente",llavePC,{tipo:"mensaje",numero,id,texto})).respuesta
const guardarTia=async d=>estado("tia",b,{...d,revision:(await estado("tia",b)).revision})
const aceptarChat=async texto=>{
 const pregunta=await hablar(texto)
 assert.match(pregunta,/SÍ \d{4}/)
 const clave=pregunta.match(/SÍ \d{4}/)[0],id=crypto.randomUUID()
 const r=await hablar(clave,admin,id)
 assert.equal(await hablar(clave,admin,id),"")
 return r
}
await guardarTia({tipo:"asistente",huella:firma("vincular prueba")})
assert.equal(await hablar("HOY",empleado),"")
assert.match(await hablar("Vincular prueba"),/vinculado/)
assert.equal(await hablar("Vincular prueba",empleado),"")
assert.match(await hablar("cliente confirmó"),/Indica el número/)
assert.match(await aceptarChat("me pagaron 1.000 #1 efectivo"),/Registrado/)
assert.match(await aceptarChat("le pagué a Luces 100 #1 transferencia"),/Registrado/)
assert.match(await hablar("me pagaron 200 mil #1 efectivo"),/saldo/)
assert.equal(await hablar("cobrar",empleado),"")
assert.match(await hablar("acepto "+creada.reservas.at(-1).personas[0].tarea.slice(0,8),empleado),/Aceptada/)
const item={...tia.catalogo[0],ejemplo:false,personas:1,responsables:[persona.id]}
await guardarTia({tipo:"servicio",servicio:item})
const nueva=async mes=>(await guardarTia({...emitir,fechaEvento:"2099-"+mes+"-05T12:00",lineas:[{...emitir.lineas[0],precioBase:item.precioBase,servicioId:item.id}]})).lista[0]
const presencial=await nueva("04")
assert.match(await aceptarChat("Cliente confirmó #"+presencial.grupo),/Tareas asignadas/)
const enlace=await nueva("06")
assert.deepEqual(await estado("c/"+enlace.codigo,"",aceptar(enlace)),{ok:true})
const revisada=await estado("tia",b)
assert(revisada.reservas.some(x=>x.codigo===enlace.codigo&&x.avisar))
const ocho=Date.parse("2099-04-05T13:00:00Z")
assert.equal(diario(revisada,ocho-1),undefined)
assert.equal(diario(revisada,ocho).numero,admin)
assert(!diario({...revisada,ultimoResumen:"2099-04-05"},ocho))
console.log("OK asistente, permisos, pagos sin duplicados, aceptación presencial y web, resumen diario")
const avisoEquipo=await reservar()
assert.match(avisoEquipo.texto,/equipo aceptó/)
assert.equal(avisoEquipo.numero,admin)
const avisoCliente=await reservar()
assert.equal(avisoCliente.numero,admin)
assert.match(avisoCliente.texto,/cliente aceptó/)
await estado("puente",llavePC,{tipo:"resultado",lote:avisoCliente.lote,estado:"enviado"})
console.log("OK alerta privada a coordinación")
