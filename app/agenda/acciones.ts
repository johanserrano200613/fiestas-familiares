"use server";

// Se conservan estos puntos de entrada para despliegues que aún tengan una
// página antigua abierta. Nunca vuelven a crear ni modificar reservas.
export async function gestionar(_id:number, _anterior:string, _datos:FormData) {
  return "El flujo anterior quedó en solo lectura. Abre Agenda.";
}
export async function responder(_id:number, _datos:FormData) {
  // La decisión nueva se asienta en la ficha por TIA o ADMIN, no aquí.
}
