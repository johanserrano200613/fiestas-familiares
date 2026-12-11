import Link from "next/link";
import { exigirRol } from "../../lib/auth";
import { db } from "../../lib/db";
import { FormularioRestablecer } from "./formulario";

export default async function Usuarios() {
  await exigirRol("ADMIN");
  const usuarios = await db.usuario.findMany({
    where: { activo: true },
    orderBy: { nombre: "asc" },
    select: { id: true, nombre: true, rol: true, debeCambiarPin: true },
  });
  return (
    <section className="space-y-5">
      <Link href="/" className="enlace inline-flex min-h-12 items-center">Nueva cotización</Link>
      <h1 className="titulo">Usuarios</h1>
      <ul className="grid gap-3 sm:grid-cols-2">
        {usuarios.map((usuario) => <li key={usuario.id} className="panel space-y-3">
          <h2 className="text-lg font-semibold">{usuario.nombre}</h2>
          <p className="text-base">{usuario.rol}{usuario.debeCambiarPin && " · Cambio de PIN pendiente"}</p>
          <FormularioRestablecer id={usuario.id} minimo={usuario.rol === "ADMIN" ? 8 : 6} />
        </li>)}
      </ul>
    </section>
  );
}
