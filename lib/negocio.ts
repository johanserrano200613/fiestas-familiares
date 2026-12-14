// El modo se decide en el servidor. Cada proceso tiene su propia base y dominio.
export function conEquipo() {
  return process.env.FIESTAS_MODO === "equipo";
}
