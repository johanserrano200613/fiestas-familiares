import assert from "node:assert/strict";
import { resumirFiesta } from "../lib/finanzas";
import { estimarPresupuesto, extrasVacios } from "../lib/presupuesto";
const cargos=[{id:1,monto:1_000_000,pagadero:true,anulado:null},{id:2,monto:800_000,pagadero:true,anulado:null}];
const movimientos=[
  {tipo:"cobro",monto:500_000,cargoId:null,reversaDeId:null},
  {tipo:"cobro",monto:300_000,cargoId:null,reversaDeId:null},
  {tipo:"pago",monto:125_000,cargoId:1,reversaDeId:null},
  {tipo:"pago",monto:175_000,cargoId:2,reversaDeId:null},
];
const r=resumirFiesta(2_400_000,1_800_000,cargos,movimientos);
assert.deepEqual([r.porCobrar,r.porPagar,r.caja,r.utilidadPrevista],[1_600_000,1_500_000,500_000,600_000]);
assert.equal(r.pagadoPorCargo.get(2),175_000);
const corregido=resumirFiesta(2_400_000,1_800_000,cargos,[...movimientos,{...movimientos[2],reversaDeId:3}]);
assert.equal(corregido.porPagar,1_625_000);
assert.equal(corregido.utilidadPrevista,600_000);
const costo={unidad:"350000",personas:"1",bloques:"2",tarifa:"50000",frecuencia:"hora"} as const;
const fila={clave:"s1",nombre:"Sonido",cantidad:1,precio:500_000,costo};
const presupuesto=estimarPresupuesto([fila,fila],extrasVacios,0,20);
assert.equal(presupuesto.costo,800_000);
assert.equal(presupuesto.precioMinimo,1_000_000);
assert.equal(presupuesto.personas,1);
assert.equal(estimarPresupuesto([fila,{...fila,costo:{...costo,personas:"2"}}],extrasVacios,0,20).completo,false);
assert.equal(estimarPresupuesto([{...fila,costo:{...costo,unidad:""}}],extrasVacios,0,20).completo,false);
assert.deepEqual(estimarPresupuesto([fila,fila],extrasVacios,250_000,20).bajoCosto,["Sonido"]);
console.log("Finanzas: abonos, pagos por persona, reversa, margen, duplicados e incertidumbre verificados.");
