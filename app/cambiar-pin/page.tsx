import { redirect } from "next/navigation";
import { usuarioActual } from "../../lib/auth";
import { FormularioCambioPin } from "./formulario";

export default async function CambiarPin() {
  const usuario = await usuarioActual();
  if (!usuario) redirect("/login");
  const minimo = usuario.rol === "ADMIN" ? 8 : 6;
  return (
    <section className="panel mx-auto max-w-md space-y-5">
      <h1 className="titulo">Cambiar PIN</h1>
      {usuario.debeCambiarPin && <p className="aviso">Cambia tu PIN para continuar a la aplicación.</p>}
      <p className="text-base">Usa entre {minimo} y 12 dígitos. Al guardar se cerrarán tus otras sesiones.</p>
      <FormularioCambioPin minimo={minimo} />
    </section>
  );
}
