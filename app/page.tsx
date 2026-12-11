import { redirect } from "next/navigation";
import { exigirRol } from "../lib/auth";

export default async function Inicio() {
  const usuario = await exigirRol();
  if (usuario.rol !== "RESPONSABLE") redirect("/cotizaciones/nueva");
  return <section className="space-y-4"><h1 className="titulo">Mis tareas</h1><p className="panel">Todavía no tienes tareas asignadas.</p></section>;
}
