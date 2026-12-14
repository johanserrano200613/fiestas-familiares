"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Actualiza el buzón mientras esté en primer plano, sin notificaciones externas.
export function Actualizar() {
  const router = useRouter();
  useEffect(()=>{
    function revisar(){if (!document.hidden) router.refresh();}
    const reloj = setInterval(revisar,30000);
    document.addEventListener("visibilitychange",revisar);
    return ()=>{clearInterval(reloj);document.removeEventListener("visibilitychange",revisar);};
  },[router]);
  return null;
}
