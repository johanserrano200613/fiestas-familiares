"use client";
import { useActionState } from "react";
import { gestionar } from "./acciones";

export function Control({id,children}:{id:number;children:React.ReactNode}) {
  const [error,accion,pendiente] = useActionState(gestionar.bind(null,id),"");
  return <form action={accion} className="panel space-y-3">
    <fieldset disabled={pendiente} className="space-y-3">{children}</fieldset>
    {error && <p role="alert" className="error">{error}</p>}
  </form>;
}
