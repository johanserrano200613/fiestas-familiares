// Los PIN de ejemplo solo se usan al cargar una base local de demostración.
export const PIN_DEMO = { tia: "123456", admin: "28461937", sonido: "345678" } as const;
export const PIN_ADMIN_DEMO_ANTERIOR = "234567";
const DEMO = new Set<string>([...Object.values(PIN_DEMO), PIN_ADMIN_DEMO_ANTERIOR]);

export function errorPinNuevo(pin: string, rol: string) {
  const minimo = rol === "ADMIN" ? 8 : 6;
  if (!/^\d+$/.test(pin) || pin.length < minimo || pin.length > 12) {
    return `El PIN debe tener entre ${minimo} y 12 dígitos.`;
  }
  if (DEMO.has(pin)) return "Elige un PIN distinto de los PIN de demostración.";
  if ("01234567890123456789".includes(pin) || "98765432109876543210".includes(pin)) {
    return "Elige un PIN sin secuencias de dígitos.";
  }
  for (let largo = 1; largo <= pin.length / 2; largo++) {
    if (pin.length % largo === 0 && pin.slice(0, largo).repeat(pin.length / largo) === pin) {
      return "Elige un PIN sin dígitos o patrones repetidos.";
    }
  }
  return null;
}
