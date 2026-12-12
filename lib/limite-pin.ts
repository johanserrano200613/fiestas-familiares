import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { headers } from "next/headers";
import { db } from "./db";
import { validarPin } from "./pin";

const MINUTO = 60;
const DIA = 24 * 60 * MINUTO;
const BLOQUEO = [5, 15, 60].map((minutos) => minutos * MINUTO);

export function huella(valor: string) {
  return createHash("sha256").update(valor).digest("hex");
}

function claveCuenta(login: string) {
  return "cuenta:" + huella(login);
}

function prefijoPareja(login: string) {
  return "pareja:" + huella(login) + ":";
}

export async function ipConfiable() {
  // Caddy sobrescribe este encabezado. Next escucha solo en loopback en producción.
  if (process.env.FIESTAS_PROXY_CONFIABLE !== "1") return null;
  const ip = (await headers()).get("x-fiestas-ip")?.trim();
  if (!ip || ip.includes("%")) return null;
  if (isIP(ip) === 4) return ip;
  if (isIP(ip) !== 6) return null;
  const normalizada = new URL("http://[" + ip + "]/").hostname.slice(1, -1);
  const ipv4 = /^::ffff:([\da-f]{1,4}):([\da-f]{1,4})$/.exec(normalizada);
  if (!ipv4) return normalizada;
  const superior = Number.parseInt(ipv4[1], 16);
  const inferior = Number.parseInt(ipv4[2], 16);
  return [superior >> 8, superior & 255, inferior >> 8, inferior & 255].join(".");
}

async function reglasDe(login: string) {
  const reglas = [{ clave: claveCuenta(login), maximo: 30, ventana: 60 * MINUTO }];
  const ip = await ipConfiable();
  if (ip) {
    const huellaIp = huella(ip);
    reglas.push(
      { clave: prefijoPareja(login) + huellaIp, maximo: 5, ventana: 5 * MINUTO },
      { clave: "ip:" + huellaIp, maximo: 20, ventana: 5 * MINUTO },
    );
  }
  return reglas;
}

type Regla = Awaited<ReturnType<typeof reglasDe>>[number];
const segundosActuales = () => Math.floor(Date.now() / 1000);

async function registrarFallo(reglas: Regla[]) {
  await db.$transaction(async (tx) => {
    // Toma el permiso de escritura antes de leer los contadores de SQLite.
    await tx.$executeRaw`UPDATE "LimitePin" SET "nivel" = "nivel" WHERE 0`;
    const ahora = segundosActuales();
    const registros = await tx.limitePin.findMany({
      where: { clave: { in: reglas.map((regla) => regla.clave) } },
    });
    if (registros.some((registro) => registro.bloqueadoHasta > ahora)) return;

    await tx.limitePin.deleteMany({ where: { reiniciaNivelEn: { lte: ahora } } });
    for (const { clave, maximo, ventana } of reglas) {
      const registro = registros.find((item) => item.clave === clave);
      const nivel = registro && registro.reiniciaNivelEn > ahora ? registro.nivel : 0;
      // Guarda solo los fallos dentro de la ventana móvil de este límite.
      const fallos = ((registro ? JSON.parse(registro.fallos) : []) as number[])
        .filter((momento) => momento > ahora - ventana);
      fallos.push(ahora);
      const bloquea = fallos.length >= maximo;
      const datos = {
        fallos: JSON.stringify(bloquea ? [] : fallos),
        bloqueadoHasta: bloquea ? ahora + BLOQUEO[nivel] : 0,
        nivel: bloquea ? Math.min(nivel + 1, BLOQUEO.length - 1) : nivel,
        reiniciaNivelEn: bloquea ? ahora + DIA : Math.max(registro?.reiniciaNivelEn ?? 0, ahora + ventana),
      };
      await tx.limitePin.upsert({ where: { clave }, update: datos, create: { clave, ...datos } });
    }
  });
}

export async function verificarIntentoPin(login: string, pin: string, pinHash?: string) {
  const reglas = await reglasDe(login);
  const bloqueado = () => db.limitePin.findFirst({
    where: { clave: { in: reglas.map((regla) => regla.clave) }, bloqueadoHasta: { gt: segundosActuales() } },
    select: { clave: true },
  });

  if (await bloqueado()) return false;
  if (/^\d{6,12}$/.test(pin) && await validarPin(pin, pinHash)) return !await bloqueado();
  await registrarFallo(reglas);
  return false;
}

export function alcanceLimitesCuenta(login: string) {
  return { OR: [{ clave: claveCuenta(login) }, { clave: { startsWith: prefijoPareja(login) } }] };
}

export const ERROR_ACCESO_PIN = "Los datos son incorrectos o el acceso está bloqueado. Los bloqueos duran 5, 15 o 60 minutos.";
