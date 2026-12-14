export const MAX_PRECIO = 999_999_999;
export const MAX_CANTIDAD = 10_000;

const pesos = new Intl.NumberFormat("es-CO", {
  style: "currency", currency: "COP", maximumFractionDigits: 0,
});

export function cop(valor: number) {
  return pesos.format(valor).replace(/\u00a0/g, " ");
}

export function fechaColombia(valor: string) {
  const [fecha, hora] = valor.split("T");
  const [anio, mes, dia] = fecha.split("-");
  return [dia + "/" + mes + "/" + anio, hora].filter(Boolean).join(" ");
}

export function calcularTotales(
  lineas: { cantidad: number; precioCobrado: number }[],
  descuento: number,
  anticipo: number,
) {
  const subtotal = lineas.reduce((suma, linea) => suma + linea.cantidad * linea.precioCobrado, 0);
  const total = subtotal - descuento;
  return { subtotal, total, saldo: total - anticipo };
}

export function excedeRango(precio: number, minimo: number | null, maximo: number | null) {
  return (minimo !== null && precio < minimo) || (maximo !== null && precio > maximo);
}
