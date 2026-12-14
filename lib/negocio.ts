// El modo se decide en el servidor. Cada proceso tiene su propia base y dominio.
export function conEquipo() {
  return process.env.FIESTAS_MODO === "equipo";
}

// La etapa nueva se habilita por instalación después de probar con datos de ejemplo.
export function flujoEventos() {
  return conEquipo() && process.env.FIESTAS_FLUJO_EVENTOS === "1";
}

// El margen deseado lo define cada negocio, nunca lo inferimos del precio base.
export function margenObjetivo() {
  const valor = Number(process.env.FIESTAS_MARGEN);
  return Number.isInteger(valor) && valor>0 && valor<100 ? valor : flujoEventos() ? 20 : null;
}
