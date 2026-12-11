"use client";

import { useState } from "react";

const miles = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });

export function CampoDinero({ etiqueta, valor, cambiar, enfocar = false }: {
  etiqueta: string;
  valor: string;
  cambiar: (valor: string) => void;
  enfocar?: boolean;
}) {
  const [textoEscrito, cambiarTextoEscrito] = useState<string | null>(null);
  return (
    <label>
      {etiqueta}
      <input
        type="text" inputMode="numeric" required autoFocus={enfocar}
        value={textoEscrito === valor || valor === "" ? valor : miles.format(Number(valor))}
        onBlur={() => cambiarTextoEscrito(null)}
        onChange={(evento) => {
          const siguiente = evento.target.value.replace(/[.\s]/g, "");
          if (/^\d{0,9}$/.test(siguiente)) {
            cambiarTextoEscrito(siguiente);
            cambiar(siguiente);
          }
        }}
      />
    </label>
  );
}
