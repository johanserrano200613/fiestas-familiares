import { randomUUID } from "node:crypto";
import { db } from "../../lib/db";
import { hoyColombia, resumirFiesta } from "../../lib/finanzas";
import { calcularTotales, cop, fechaColombia, MAX_PRECIO } from "../../lib/formato";
import { leerPresupuesto } from "../../lib/presupuesto";
import { FormularioFinanzas } from "./formulario";
import { PersonalFiesta } from "./turnos";

function Monto() {
  return <label>Monto (COP)<input name="monto" type="number" min={1} max={MAX_PRECIO} inputMode="numeric" required /></label>;
}
function DatosMovimiento({hoy}: {hoy:string}) {
  return <>
    <Monto/>
    <label>Fecha<input name="fecha" type="date" defaultValue={hoy} max={hoy} required/></label>
    <label>Medio<select name="medio" required><option>Efectivo</option><option>Transferencia</option><option>Otro</option></select></label>
    <label>Nota (opcional)<input name="nota" maxLength={160}/></label>
  </>;
}
export async function FichaFinanzas({id, nombre, admin}: {id:number; nombre:string; admin:boolean}) {
  const v = await db.version.findUnique({where:{id},include:{
    reserva:true, lineas:true, cotizacion:{include:{
      cargos:{orderBy:{id:"asc"}}, movimientos:{orderBy:[{fecha:"desc"},{id:"desc"}]},
    }},
  }});
  if (!v || v.cotizacion.versionAceptadaId !== v.id) return null;
  const c=v.cotizacion;
  const hoy=hoyColombia();
  const venta=calcularTotales(v.lineas,v.descuento,v.anticipo).total;
  const legado=v.reserva?.recibido ?? 0;
  const [evento,resolucion]=await Promise.all([
    db.eventoOperativo.findUnique({where:{cotizacionId:c.id},select:{cancelado:true}}),
    db.decisionFiesta.findUnique({where:{clave:`devolucion:${c.id}:${v.id}`}}),
  ]);
  const cancelada=!!evento?.cancelado;
  const cargosVisibles = admin ? c.cargos : c.cargos.filter(a=>a.pagadero);
  const f=resumirFiesta(venta,admin ? v.costoEstimado : null,cargosVisibles,c.movimientos,legado,{cancelada,devuelto:resolucion?.monto??0});
  const activos=cargosVisibles.filter(a=>!a.anulado);
  const pendientes=activos.filter(a=>a.pagadero && a.monto>(f.pagadoPorCargo.get(a.id)??0));
  const cerrada=Boolean(c.cierreFinanciero);
  const presupuesto=leerPresupuesto(v.presupuestoInterno);
  const mensaje = `Hola, ${v.cliente}. De la cotización #${c.id} queda pendiente ${cop(f.porCobrar)}${c.venceCobro ? " para el "+fechaColombia(c.venceCobro) : ""}. Gracias.`;
  return <section className="panel space-y-4" aria-label="Control privado de la fiesta">
    <h2 className="subtitulo">Plata de esta fiesta</h2>
    <p>Solo para tu negocio · {cerrada ? "Cierre registrado" : "En seguimiento"}</p>
    {cancelada && <p>El saldo de venta no se cobra tras cancelar; los pagos ya acordados se conservan.</p>}
    <dl className="grid grid-cols-2 gap-3">
      <div><dt>Por cobrar</dt><dd className="font-semibold">{cop(f.porCobrar)}</dd></div>
      <div><dt>Por pagar acordado</dt><dd className="font-semibold">{cop(f.porPagar)}</dd></div>
      <div><dt>Entró</dt><dd>{cop(f.cobrado)}</dd></div>
      <div><dt>Pagos a terceros</dt><dd>{cop(f.pagado)}</dd></div>
      {f.devuelto>0 && <div><dt>Devuelto al cliente</dt><dd>{cop(f.devuelto)}</dd></div>}
      <div><dt>Flujo de caja</dt><dd>{cop(f.caja)}</dd></div>
      {admin && (!cancelada || cerrada) && <div><dt>{cerrada?"Resultado al cierre":"Ganancia prevista"}</dt><dd>{cerrada?cop(f.utilidadRegistrada):f.utilidadPrevista===null?"Costos incompletos":cop(f.utilidadPrevista)}</dd></div>}
    </dl>
    {admin && cerrada && !cancelada && venta > 0 && <p>Margen real {(100*f.utilidadRegistrada/venta).toFixed(1)} %.
      {presupuesto && 100*f.utilidadRegistrada/venta < presupuesto.margen && " Quedó por debajo del objetivo."}</p>}
    {!cerrada && !cancelada && v.anticipo > f.cobrado && <p className="aviso">Falta registrar {cop(v.anticipo-f.cobrado)} de anticipo.</p>}
    {admin && !cerrada && Boolean(f.costoSinReconciliar) && <p>Hay {cop(f.costoSinReconciliar!)} del presupuesto sin conciliar con costos reales. Eso no es una deuda confirmada.</p>}
    {legado>0 && <p>Incluye {cop(legado)} del anticipo histórico. No lo vuelvas a registrar.</p>}
    {admin && presupuesto && <details>
      <summary className="min-h-12 cursor-pointer font-semibold">Costos previstos y personal</summary>
      <p>{presupuesto.personas} puestos de trabajo estimados. Las personas asignadas se registran aparte.</p>
      <ul>{presupuesto.grupos.map(s=><li key={s.clave}>{s.nombre} · {s.personas ?? "Personal por definir"} · {s.costo===null?"Costo por definir":cop(s.costo)}</li>)}</ul>
    </details>}
    <PersonalFiesta versionId={id} cotizacionId={c.id} plan={presupuesto} inicio={v.fechaEvento} montaje={v.montajeEvento} desmontaje={v.desmontajeEvento} cerrada={cerrada||cancelada}/>
    <div className="grid gap-3 sm:grid-cols-2">
      {!cerrada && f.porCobrar>0 && <details open={false} className="rounded border border-contorno p-3">
        <summary className="min-h-10 cursor-pointer font-semibold">Registrar cobro</summary>
        <FormularioFinanzas id={id} operacion="cobro" boton="Guardar abono" clave={randomUUID()}>
          <DatosMovimiento hoy={hoy}/>
          <label>Quién recibió el cobro<input name="persona" maxLength={100} defaultValue={nombre} required/></label>
        </FormularioFinanzas>
      </details>}
      {!cerrada && <details className="rounded border border-contorno p-3">
        <summary className="min-h-10 cursor-pointer font-semibold">Registrar pago</summary>
        {pendientes.length===0 ? <p>Primero agrega el costo acordado con la persona.</p> : <FormularioFinanzas id={id} operacion="pago" boton="Guardar pago" clave={randomUUID()}>
          <label>A quién y por qué<select name="cargo" required>{pendientes.map(a=><option key={a.id} value={a.id}>{a.beneficiario}: {a.concepto} ({cop(a.monto-(f.pagadoPorCargo.get(a.id)??0))} pendientes)</option>)}</select></label>
          <DatosMovimiento hoy={hoy}/>
        </FormularioFinanzas>}
      </details>}
    </div>
    {!cerrada && f.porCobrar>0 && <details>
      <summary className="min-h-12 cursor-pointer font-semibold">Próximo cobro {c.venceCobro ? "· "+fechaColombia(c.venceCobro) : ""}</summary>
      <FormularioFinanzas id={id} operacion="vencimiento" boton="Guardar fecha de cobro">
        <label>Fecha límite<input type="date" name="vence" defaultValue={c.venceCobro ?? ""}/></label>
      </FormularioFinanzas>
      <a className="enlace inline-flex min-h-12 items-center" href={`https://wa.me/${v.telefono.replace(/^\+/,"")}?text=${encodeURIComponent(mensaje)}`} target="_blank" rel="noopener noreferrer">Cobrar por WhatsApp</a>
    </details>}
    <details className="space-y-2">
      <summary className="min-h-12 cursor-pointer font-semibold">Costos y pagos por persona</summary>
      {activos.length===0 && <p>Sin costos reales registrados.</p>}
      {activos.map(a => {
        const pagado = f.pagadoPorCargo.get(a.id) ?? 0;
        return <article className="rounded border border-contorno p-3" key={a.id}>
          <p className="font-semibold">{a.beneficiario} · {a.concepto}</p>
          <p>{a.pagadero ? `Acordado ${cop(a.monto)} · Pagado ${cop(pagado)} · Falta ${cop(a.monto-pagado)}` : `Costo interno ${cop(a.monto)} (sin pago pendiente)`}</p>
          {a.vence && a.pagadero && pagado<a.monto && <p>Vence {fechaColombia(a.vence)}</p>}
          {!cerrada && !pagado && <details><summary className="cursor-pointer">Corregir este costo</summary>
            <FormularioFinanzas id={id} operacion="anularCargo" boton="Anular costo">
              <input type="hidden" name="cargo" value={a.id}/>
              <label>Motivo<input name="nota" maxLength={160} required/></label>
            </FormularioFinanzas>
          </details>}
        </article>;
      })}
      {!cerrada && <FormularioFinanzas id={id} operacion="cargo" boton="Agregar costo acordado">
        <label>Trabajador, proveedor o negocio<input name="persona" required maxLength={100}/></label>
        <label>Concepto<input name="concepto" required maxLength={160}/></label>
        <Monto/>
        <label>Fecha de pago prevista<input name="vence" type="date"/></label>
        {admin && <label>Tipo<select name="pagadero"><option value="si">Pago a realizar</option><option value="no">Costo interno sin pago</option></select></label>}
      </FormularioFinanzas>}
    </details>
    <details className="space-y-2">
      <summary className="min-h-12 cursor-pointer font-semibold">Historial de cobros y pagos</summary>
      {c.movimientos.length===0 && <p>Sin movimientos nuevos.</p>}
      {c.movimientos.map(m=><div className="border-b border-contorno pb-2" key={m.id}>
        <p>{fechaColombia(m.fecha)} · {m.reversaDeId ? "Reversa de " : ""}{m.tipo} · {cop(m.monto)} · {m.persona} ({m.medio})</p>
        {m.nota && <p>{m.nota}</p>}
        {!cerrada && !(m.tipo==="cobro" && resolucion) && !m.reversaDeId && !c.movimientos.some(x=>x.reversaDeId===m.id) && <details>
          <summary className="cursor-pointer">Corregir o registrar devolución total</summary>
          <FormularioFinanzas id={id} operacion="revertir" boton="Registrar reversa">
            <input type="hidden" name="movimiento" value={m.id}/>
            <label>Motivo<input name="nota" required maxLength={160}/></label>
          </FormularioFinanzas>
        </details>}
      </div>)}
      {cargosVisibles.filter(a=>a.anulado).map(a=><p key={a.id}>Costo anulado · {a.beneficiario} · {cop(a.monto)} · {a.motivoAnulacion}</p>)}
    </details>
    {!cerrada ? <details>
      <summary className="min-h-12 cursor-pointer font-semibold">Cerrar cuentas</summary>
      <FormularioFinanzas id={id} operacion="cerrar" boton="Cerrar fiesta">
        <label><input type="checkbox" name="confirmar" value="si" required/> Registré todos los costos reales y revisé ambos saldos.</label>
      </FormularioFinanzas>
    </details> : admin && <FormularioFinanzas id={id} operacion="reabrir" boton="Reabrir el cierre"/>}
  </section>;
}
