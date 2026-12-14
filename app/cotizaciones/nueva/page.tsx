import Link from "next/link";
import { conEquipo, flujoEventos, margenObjetivo } from "../../../lib/negocio";
import { exigirRol } from "../../../lib/auth";
import { db } from "../../../lib/db";
import { serviciosParaCotizar } from "../../../lib/cotizacion";
import { FormularioCotizacion } from "../formulario";

function vigenciaEnSieteDias() {
  const hoyEnColombia = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const fecha = new Date(hoyEnColombia + "T00:00:00Z");
  fecha.setUTCDate(fecha.getUTCDate() + 7);
  return fecha.toISOString().slice(0, 10);
}

export default async function NuevaCotizacion() {
  const usuario = await exigirRol("TIA", "ADMIN");
  const admin = usuario.rol === "ADMIN";
  const [servicios, plantillas] = await Promise.all([
    serviciosParaCotizar(admin),
    db.plantillaCotizacion.findMany({
      orderBy: { nombre: "asc" },
      select: { id: true, nombre: true, lineas: { orderBy: { id: "asc" }, select: { servicioId: true, cantidad: true } } },
    }),
  ]);
  const responsables = admin && flujoEventos() ? await db.usuario.findMany({
    where:{rol:"RESPONSABLE",activo:true},select:{id:true,nombre:true},orderBy:{nombre:"asc"},
  }) : [];
  const avisos = conEquipo() && !flujoEventos() ? await db.reserva.count({where:{confirmada:null,OR:[
    {tareas:{some:{respuesta:"Rechazada"}}},
    {limite:{lt:new Date()},tareas:{some:{respuesta:"Pendiente"}}},
    {tareas:{every:{respuesta:"Aceptada"}}}
  ]}}) : 0;
  return (
    <section className="space-y-5">
      <h1 className="titulo">Nueva cotización</h1>
      {avisos > 0 && <Link className="aviso block" href="/agenda">Revisar agenda · {avisos} por atender →</Link>}
      <FormularioCotizacion admin={admin} equipo={flujoEventos()} responsables={responsables} margen={admin ? margenObjetivo() : null} usuarioId={usuario.id} servicios={servicios} plantillas={plantillas} vigenciaInicial={vigenciaEnSieteDias()} />
    </section>
  );
}
