import { Actualizar } from "./actualizar";
import { db } from "../../lib/db";
import { cop, fechaColombia } from "../../lib/formato";
import { Control } from "./control";

export async function Coordinacion({id,admin}:{id:number;admin:boolean}) {
  const v = await db.version.findUniqueOrThrow({where:{id},include:{
    lineas:{include:{servicio:true}},reserva:{include:{tareas:{include:{usuario:{select:{nombre:true}}}}}}
  }});
  const r = v.reserva;
  if (!v.fechaEvento) return <p className="aviso">Para reservar, crea una versión con fecha y hora.</p>;
  if (r?.confirmada) return <p className="panel">Fecha confirmada · {fechaColombia(v.fechaEvento)} · {r.excepcion ? "Autorizó "+r.excepcion : "Recibido "+cop(r.recibido)}</p>;
  const gente = await db.usuario.findMany({where:{activo:true,rol:"RESPONSABLE"},select:{id:true,nombre:true}});
  return <Control id={id} key={r ? "solicitada":"nueva"}>
    {r && r.tareas.some(t=>t.respuesta==="Pendiente") && <Actualizar/>}
    <h2 className="subtitulo">{fechaColombia(v.fechaEvento)}</h2>
    {!r ? <>
      <details open={v.lineas.some(l=>!l.servicio?.responsableId || (l.servicio.personas ?? 1)>1)}>
        <summary className="secundario">Revisar personal</summary>
        {v.lineas.map(l=><fieldset key={l.id} className="my-3">
          <legend>{l.descripcion} · {l.servicio?.personas ?? 1} personas</legend>
          {Array.from({length:l.servicio?.personas ?? 1},(_,i)=>
            <label key={i}>Responsable {i+1}
              <select name={"personal-"+l.id} defaultValue={i===0 ? l.servicio?.responsableId ?? "" : ""}>
                <option value="">Selecciona</option>
                {gente.map(p=><option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
            </label>)}
        </fieldset>)}
      </details>
      <p>Envía las tareas a la app del equipo. La fecha queda pendiente.</p>
      <button className="boton w-full" name="accion" value="solicitar">Confirmar cotización</button>
    </> : <>
      {r.tareas.map(t=><p key={t.id}>{t.usuario.nombre} · {t.respuesta}</p>)}
      {r.tareas.every(t=>t.respuesta==="Aceptada") ? <>
        <label>Anticipo recibido · previsto {cop(v.anticipo)}<input name="monto" type="number" min="0" inputMode="numeric"/></label>
        <label>Método<select name="metodo"><option value="">Selecciona</option><option>Efectivo</option><option>Transferencia</option><option>Otro</option></select></label>
        {admin && <label><input type="checkbox" name="excepcion" value="si"/> Autorizo sin anticipo con mi nombre</label>}
        <button className="boton w-full" name="accion" value="cerrar">Confirmar fecha</button>
      </> : <p>Plazo de respuesta · {r.limite.toLocaleString("es-CO",{timeZone:"America/Bogota"})}</p>}
      <details><summary className="secundario">Cambiar equipo</summary>
        <p>Se retirarán todas las tareas y sus respuestas.</p>
        <button className="secundario" name="accion" value="cancelar" formNoValidate>Retirar solicitudes</button>
      </details>
    </>}
  </Control>;
}
