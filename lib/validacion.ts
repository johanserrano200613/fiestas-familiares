export class ErrorFormulario extends Error {}

export function texto(valor: unknown, etiqueta: string, maximo: number, opcional = false) {
  if (typeof valor !== "string" || valor.trim().length > maximo || (!opcional && !valor.trim())) {
    throw new ErrorFormulario("Revisa el campo " + etiqueta + ".");
  }
  return valor.trim();
}

export function entero(valor: unknown, etiqueta: string, maximo: number, minimo = 0) {
  if (typeof valor !== "string" || !/^\d+$/.test(valor) || Number(valor) > maximo || Number(valor) < minimo) {
    throw new ErrorFormulario(`Ingresa ${etiqueta} entre ${minimo} y ${maximo}, en números enteros.`);
  }
  return Number(valor);
}
