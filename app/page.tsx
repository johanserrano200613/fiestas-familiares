import Link from "next/link";
import { exigirRol } from "../lib/auth";

export default async function Inicio() {
  const usuario = await exigirRol();
  if (usuario.rol === "RESPONSABLE") {
    return <section className="space-y-4"><h1 className="titulo">Mis tareas</h1><p className="panel">Todavía no tienes tareas asignadas.</p></section>;
  }
  return (
    <section className="space-y-5">
      <h1 className="titulo">Hola, {usuario.nombre}</h1>
      <div className="grid max-w-xl gap-3">
        <Link href="/cotizaciones/nueva" className="boton min-h-20 text-xl">Nueva cotización</Link>
        {usuario.rol === "ADMIN" && <>
          <Link href="/catalogo" className="secundario min-h-16 text-lg">Editar catálogo</Link>
          <Link href="/usuarios" className="secundario min-h-16 text-lg">Usuarios</Link>
        </>}
      </div>
    </section>
  );
}
