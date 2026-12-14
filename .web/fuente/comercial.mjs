// La lista llega de más reciente a más antigua. Una versión sustituye a la anterior.
export function comercial(e){
 const ultimas=new Map(),aceptadas=new Set(),usos=new Map()
 for(const x of e.lista){
  if(x.aceptada)aceptadas.add(x.grupo)
  if(!x.borrador&&!ultimas.has(x.grupo))ultimas.set(x.grupo,x)
 }
 const pendientes=[]
 for(const x of ultimas.values()){
  if(x.revocado||x.archivado||x.ejemplo)continue
  if(x.enviada&&!aceptadas.has(x.grupo))pendientes.push(x)
  for(const id of new Set(x.serviciosUsados))usos.set(id,(usos.get(id)||0)+1)
 }
 const servicios=e.catalogo.filter(s=>s.activo).sort((a,b)=>(usos.get(b.id)||0)-(usos.get(a.id)||0))
 return {pendientes,servicios:servicios.map((s,i)=>({...s,recomendado:i<3&&usos.has(s.id)}))}
}
// Solo trasladamos productos y cantidades. El cliente y los importes se completan de nuevo.
export function duplicar(e,d){
 return d.lineas.map(l=>{
  const s=e.catalogo.find(x=>x.activo&&x.id===l.servicioId)
  if(!s)return {cantidad:l.cantidad,servicioId:null,descripcion:l.descripcion,unidad:l.unidad,incluye:"",precioBase:null,precioCobrado:"",minimo:null,maximo:null}
  return {cantidad:l.cantidad,servicioId:s.id,descripcion:s.nombre,unidad:s.unidad,incluye:s.incluye,precioBase:s.precioBase,precioCobrado:s.desde?"":s.precioBase??"",minimo:s.minimo,maximo:s.maximo}
 })
}
