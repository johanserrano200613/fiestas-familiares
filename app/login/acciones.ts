"use server";

import { redirect } from "next/navigation";
import { entrar, salir } from "../../lib/auth";
import { ERROR_ACCESO_PIN } from "../../lib/limite-pin";

export async function iniciarSesion(_estado: string, form: FormData) {
  if (await entrar(String(form.get("nombre") ?? ""), String(form.get("pin") ?? ""))) redirect("/");
  return ERROR_ACCESO_PIN;
}

export async function cerrarSesion() {
  await salir();
  redirect("/login");
}
