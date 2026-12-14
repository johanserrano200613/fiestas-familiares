import {resumirFiesta} from "./lib/finanzas.ts"

// El anticipo previsto solo cuenta cuando quedó registrado al confirmar.
export function saldo(e,m){
 const reserva=e.reservas.find(r=>r.codigo===m.codigo)
 const anticipo=reserva?.anticipo?.monto||0
 const lista=m.movimientos||[]
 const resumen=resumirFiesta(m.total,null,[],lista.map(x=>({
  tipo:"cobro",cargoId:null,monto:x.monto,reversaDeId:x.tipo==="devolucion"?1:null
 })),anticipo)
 return {...resumen,anticipo,lista}
}
