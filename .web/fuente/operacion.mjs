// Horas locales de Colombia. Si falta el intervalo se protege el día completo.
export const instante=s=>Date.parse(s+"-05:00")
export function franja(r){
 const dia=instante(r.fecha.slice(0,10)+"T00:00")
 const margen=(r.traslado||0)*60000
 return r.inicio&&r.fin?[instante(r.inicio)-margen,instante(r.fin)+margen]:[dia,dia+86400000]
}
export function colision(a,b){
 const [i,f]=franja(a),[ini,fin]=franja(b)
 return i<fin&&ini<f&&(a.personas.some(p=>b.personas.some(q=>q.id===p.id))||a.equipos.some(k=>b.equipos.includes(k)))
}
export const pagado=p=>(p.pagos||[]).reduce((s,x)=>s+(x.reversa?-x.monto:x.monto),0)
