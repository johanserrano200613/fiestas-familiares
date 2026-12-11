"use server";

import { redirect } from "next/navigation";
import { entrar, salir } from "../../lib/auth";

export async function iniciarSesion(_estado: string, form: FormData) {
  if (await entrar(String(form.get("nombre") ?? ""), String(form.get("pin") ?? ""))) redirect("/");
  return "Nombre o PIN incorrecto, o acceso bloqueado. Después de 5 intentos fallidos, espera 15 minutos.";
}

export async function cerrarSesion() {
  await salir();
  redirect("/login");
}
