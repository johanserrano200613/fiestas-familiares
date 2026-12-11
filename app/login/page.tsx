import { redirect } from "next/navigation";
import { usuarioActual } from "../../lib/auth";
import { Login } from "./formulario";

export default async function PaginaLogin() {
  const usuario = await usuarioActual();
  if (usuario) redirect(usuario.debeCambiarPin ? "/cambiar-pin" : "/");
  return (
    <section className="panel mx-auto mt-8 max-w-md space-y-6 sm:mt-16">
      <h1 className="titulo">Inicia sesión</h1>
      <Login />
    </section>
  );
}
