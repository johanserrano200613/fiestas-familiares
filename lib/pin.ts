import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derivar = promisify(scrypt);

export function normalizarNombre(nombre: string) {
  return nombre.trim().normalize("NFKC").replace(/\s+/g, " ").toLocaleLowerCase("es-CO");
}

export async function hashPin(pin: string) {
  const sal = randomBytes(16).toString("hex");
  const hash = (await derivar(pin, sal, 64)) as Buffer;
  return sal + ":" + hash.toString("hex");
}

export async function validarPin(pin: string, guardado?: string) {
  const [sal, hash] = (guardado ?? "01234567890123456789012345678901:" + "0".repeat(128)).split(":");
  const calculado = (await derivar(pin, sal, 64)) as Buffer;
  return timingSafeEqual(calculado, Buffer.from(hash, "hex")) && Boolean(guardado);
}
