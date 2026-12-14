"use client";
import { useActionState, type ReactNode } from "react";
import { registrarDecision } from "./decision-acciones";
export function DecisionForm({cotizacionId,versionId,operacion,children,boton}:{
 cotizacionId:number;versionId:number;operacion:string;children:ReactNode;boton:string;
}) {
 const [estado,accion,ocupado]=useActionState(registrarDecision.bind(null,cotizacionId,versionId),"");
 const ok=estado.startsWith("Guardado.");
 return <form className="space-y-2" action={accion}>
   <input type="hidden" name="operacion" value={operacion}/>
   <fieldset disabled={ocupado} className="space-y-2">{children}
     <button className="secundario">{ocupado?"Guardando…":boton}</button>
   </fieldset>
   {estado && <p role={ok?"status":"alert"}>{ok?"Guardado.":estado}</p>}
 </form>;
}
