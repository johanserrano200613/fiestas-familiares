"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import type { Linea, Servicio, Version } from "../../generated/prisma/client";
import { calcularTotales, cop, fechaColombia, MAX_CANTIDAD, MAX_PRECIO } from "../../lib/formato";
import { guardarCotizacion } from "./acciones";
import { evaluar, ventaObjetivo } from "../../lib/costos";
import { CampoDinero } from "./campo-dinero";
import { guardadoPendiente, prefijoBorrador } from "./borrador-local";
import { EditorLinea } from "./linea-editor";
import { costoDesdeCatalogo, estimarPresupuesto, extrasVacios, leerPresupuesto, type EdicionCosto } from "../../lib/presupuesto";
import { PresupuestoEditor } from "./presupuesto-editor";

type ServicioCotizable = Pick<Servicio, "id" | "nombre" | "categoria" | "unidad" | "incluye" | "precioBase" | "minimo" | "maximo" | "ejemplo">
  & Partial<Pick<Servicio, "costoUnidad" | "horas" | "personas" | "tarifa" | "responsableId">>;
type VersionFormulario = Pick<Version, "id" | "revision" | "cliente" | "telefono" | "fechaEvento" | "montajeEvento" | "desmontajeEvento" | "lugar" | "vigencia" | "descuento" | "anticipo">
  & Partial<Pick<Version, "presupuestoInterno">>
  & { trasladoAntesMin?: number; trasladoDespuesMin?: number; lineas: Pick<Linea, "id" | "servicioId" | "descripcion" | "unidad" | "incluye" | "cantidad" | "precioBase" | "precioCobrado" | "minimo" | "maximo">[] };
export type LineaFormulario = {
  clave: number;
  id?: number;
  servicioId: number | null;
  descripcion: string;
  unidad: string;
  incluye: string;
  precioBase: string;
  precioCobrado: string;
  cantidad: string;
  minimo: number | null;
  maximo: number | null;
  ejemplo: boolean;
  baseCatalogo?: number | null;
};

type Plantilla = { id: number; nombre: string; lineas: { servicioId: number; cantidad: number }[] };

function prepararLinea(clave: number, servicio?: ServicioCotizable, cantidad = 1): LineaFormulario {
  const precio = servicio?.precioBase?.toString() ?? "";
  return {
    clave, servicioId: servicio?.id ?? null, descripcion: servicio?.nombre ?? "",
    unidad: servicio?.unidad ?? "", incluye: servicio?.incluye ?? "",
    precioBase: precio, precioCobrado: precio, cantidad: String(cantidad),
    minimo: servicio?.minimo ?? null, maximo: servicio?.maximo ?? null,
    ejemplo: servicio?.ejemplo ?? false, baseCatalogo: servicio?.precioBase,
  };
}

function prepararBusqueda(texto: string) {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es-CO");
}

export function FormularioCotizacion({ margen, servicios, plantillas = [], version, vigenciaInicial, usuarioId, equipo = false, admin, responsables = [] }: {
  admin: boolean;
  equipo?: boolean;
  responsables?: {id:number;nombre:string}[];
  margen:number | null;
  servicios: ServicioCotizable[];
  plantillas?: Plantilla[];
  usuarioId: number;
  version?: VersionFormulario;
  vigenciaInicial?: string;
}) {
  const [lineas, cambiarLineas] = useState<LineaFormulario[]>(() =>
    version?.lineas.map((linea, clave) => ({
      ...linea, clave, cantidad: String(linea.cantidad), precioCobrado: String(linea.precioCobrado),
      precioBase: linea.precioBase === null ? "" : String(linea.precioBase),
      baseCatalogo: servicios.find((servicio) => servicio.id === linea.servicioId)?.precioBase,
      ejemplo: servicios.some((servicio) => servicio.id === linea.servicioId && servicio.ejemplo),
    })) ?? [],
  );
  const siguienteClave = useRef(lineas.length);
  const [paso, cambiarPaso] = useState<"armar" | "cerrar">("armar");
  const pasoActivo = useRef<HTMLHeadingElement>(null);
  const [busqueda, buscar] = useState("");
  const [categoria, cambiarCategoria] = useState<string | null>(null);
  const [cliente, cambiarCliente] = useState(version?.cliente ?? "");
  const [telefono, cambiarTelefono] = useState(version?.telefono ?? "");
  const [fechaEvento, cambiarFechaEvento] = useState(version?.fechaEvento ?? "");
  const [montajeEvento, cambiarMontaje] = useState(version?.montajeEvento ?? "");
  const [desmontajeEvento, cambiarDesmontaje] = useState(version?.desmontajeEvento ?? "");
  const [trasladoAntesMin, cambiarTrasladoAntes] = useState(String(version?.trasladoAntesMin ?? 0));
  const [trasladoDespuesMin, cambiarTrasladoDespues] = useState(String(version?.trasladoDespuesMin ?? 0));
  const [extrasCosto, cambiarExtrasCosto] = useState(() => leerPresupuesto(admin ? version?.presupuestoInterno : null)?.extras ?? extrasVacios);
  const [costosEditados, cambiarCostos] = useState<Record<number,EdicionCosto>>(() => Object.fromEntries(
    (leerPresupuesto(admin ? version?.presupuestoInterno : null)?.ediciones ?? []).map((e,i)=>[i,e]),
  ));
  const [lugar, cambiarLugar] = useState(version?.lugar ?? "");
  const [vigencia, cambiarVigencia] = useState(version?.vigencia ?? vigenciaInicial ?? "");
  const [descuento, cambiarDescuento] = useState(String(version?.descuento ?? 0));
  const [anticipo, cambiarAnticipo] = useState(String(version?.anticipo ?? 0));
  const [error, guardar, pendiente] = useActionState(async (anterior: string, datos: FormData) => {
    const resultado = await guardarCotizacion(version?.id ?? null, version?.revision ?? 0, anterior, datos);
    if (resultado) try { sessionStorage.removeItem(guardadoPendiente); } catch { /* Almacenamiento opcional. */ }
    return resultado;
  }, "");
  const [avisoPlantilla, mostrarAvisoPlantilla] = useState("");
  const [panel, mostrarPanel] = useState(false);
  const dialogo = useRef<HTMLDialogElement>(null);
  const tituloPanel = useRef<HTMLHeadingElement>(null);
  const quienAbrio = useRef<HTMLElement | null>(null);
  const listaPanel = useRef<HTMLUListElement>(null);
  const [quitada, cambiarQuitada] = useState<{ linea: LineaFormulario; indice: number; abierta: boolean } | null>(null);
  const [avisoAgregados, mostrarAvisoAgregados] = useState("");
  const [abiertas, cambiarAbiertas] = useState<number[]>([]);
  const [listo, activarGuardado] = useState(false);
  const claveBorrador = prefijoBorrador + usuarioId + ":" + (version?.id ?? "nueva") + ":" + (version?.revision ?? 0);
  const datosLocales = { lineas, paso, cliente, telefono, fechaEvento, lugar, vigencia, descuento, anticipo, montajeEvento, desmontajeEvento,
    ...(equipo ? {trasladoAntesMin,trasladoDespuesMin} : {}),
    ...(admin && equipo ? {extrasCosto,costosEditados} : {}),
  };
  const contenido = JSON.stringify(datosLocales);
  const inicial = useRef(contenido);
  const [oferta, ofrecer] = useState<{ fecha: string; datos: typeof datosLocales } | null>(null);
  const [retomado, marcarRetomado] = useState(false);

  useEffect(() => {
    try {
      const encontrado = JSON.parse(localStorage.getItem(claveBorrador) ?? "null");
      if (Array.isArray(encontrado?.datos?.lineas) && !Number.isNaN(Date.parse(encontrado.fecha))) {
        if (!admin && encontrado.datos && ("extrasCosto" in encontrado.datos || "costosEditados" in encontrado.datos)) {
          delete encontrado.datos.extrasCosto;
          delete encontrado.datos.costosEditados;
          try { localStorage.setItem(claveBorrador, JSON.stringify(encontrado)); }
          catch { /* No depende del almacenamiento. */ }
        }
        ofrecer(encontrado);
        return;
      }
    } catch { /* El navegador puede bloquear el almacenamiento. */ }
    activarGuardado(true);
  }, [admin, claveBorrador]);

  useEffect(() => {
    if (!listo || pendiente || contenido === inicial.current) return;
    try { localStorage.setItem(claveBorrador, JSON.stringify({ fecha: new Date().toISOString(), datos: JSON.parse(contenido) })); }
    catch { /* El formulario funciona aunque el almacenamiento esté bloqueado. */ }
  }, [claveBorrador, contenido, listo, pendiente]);

  useEffect(() => {
    const modal = dialogo.current;
    if (!panel || !modal) return;

    const cuerpo = document.body;
    const raiz = document.documentElement;
    const y = window.scrollY;
    const x = window.scrollX;
    const previo = { position: cuerpo.style.position, top: cuerpo.style.top, width: cuerpo.style.width, overflow: cuerpo.style.overflow };
    const previoRaiz = raiz.style.overflow;
    const destino = quienAbrio.current;
    Object.assign(cuerpo.style, { position: "fixed", top: `-${y}px`, width: "100%", overflow: "hidden" });
    raiz.style.overflow = "hidden";
    modal.showModal();
    tituloPanel.current?.focus({ preventScroll: true });

    const zona = window.visualViewport;
    let fotograma = 0;
    function ajustar() {
      if (!zona) return;
      const fondo = Math.max(0, window.innerHeight - zona.height - zona.offsetTop);
      modal?.style.setProperty("--agregados-fondo", `${fondo}px`);
      modal?.style.setProperty("--agregados-alto", `${zona.height}px`);
      window.cancelAnimationFrame(fotograma);
      fotograma = window.requestAnimationFrame(() => {
        const enfocado = document.activeElement;
        const lista = listaPanel.current;
        if (!lista || !(enfocado instanceof HTMLElement) || !lista.contains(enfocado)) return;
        const limites = lista.getBoundingClientRect();
        const campo = enfocado.getBoundingClientRect();
        if (campo.bottom > limites.bottom - 8) lista.scrollTop += campo.bottom - limites.bottom + 8;
        else if (campo.top < limites.top + 8) lista.scrollTop -= limites.top - campo.top + 8;
      });
    }
    ajustar();
    zona?.addEventListener("resize", ajustar);
    zona?.addEventListener("scroll", ajustar);
    modal.addEventListener("focusin", ajustar);
    return () => {
      window.cancelAnimationFrame(fotograma);
      zona?.removeEventListener("resize", ajustar);
      zona?.removeEventListener("scroll", ajustar);
      modal.removeEventListener("focusin", ajustar);
      if (modal.open) modal.close();
      Object.assign(cuerpo.style, previo);
      raiz.style.overflow = previoRaiz;
      window.scrollTo(x, y);
      if (destino?.isConnected) destino.focus({ preventScroll: true });
    };
  }, [panel]);

  function abrirPanel() {
    if (panel) return;
    quienAbrio.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    mostrarPanel(true);
  }

  function quitarLinea(linea: LineaFormulario, indice: number) {
    cambiarQuitada({ linea, indice, abierta: abiertas.includes(linea.clave) });
    cambiarLineas((actuales) => actuales.filter((item) => item.clave !== linea.clave));
    cambiarAbiertas((actuales) => actuales.filter((clave) => clave !== linea.clave));
    mostrarAvisoAgregados(`${linea.descripcion || "Línea libre"} eliminada de la cotización.`);
    requestAnimationFrame(() => document.getElementById("deshacer-quitada")?.focus({ preventScroll: true }));
  }

  function deshacerQuitar() {
    if (!quitada || lineas.length >= 50) return;
    const { linea, indice, abierta } = quitada;
    cambiarLineas((actuales) => [...actuales.slice(0, indice), linea, ...actuales.slice(indice)]);
    if (abierta) cambiarAbiertas((actuales) => [...actuales, linea.clave]);
    cambiarQuitada(null);
    mostrarAvisoAgregados("Línea restaurada.");
    requestAnimationFrame(() => document.getElementById(`detalle-linea-${linea.clave}`)?.focus());
  }

  function resolverBorrador(retomar: boolean) {
    if (!oferta) return;
    if (retomar) {
      const datos = oferta.datos;
      cambiarLineas(datos.lineas);
      siguienteClave.current = Math.max(-1, ...datos.lineas.map((linea) => linea.clave)) + 1;
      cambiarCliente(datos.cliente); cambiarTelefono(datos.telefono);
      cambiarFechaEvento(datos.fechaEvento); cambiarMontaje(datos.montajeEvento ?? ""); cambiarDesmontaje(datos.desmontajeEvento ?? "");
      if (equipo) {
        cambiarTrasladoAntes(datos.trasladoAntesMin ?? "0");
        cambiarTrasladoDespues(datos.trasladoDespuesMin ?? "0");
      }
      if (admin && equipo) { cambiarExtrasCosto(datos.extrasCosto ?? extrasVacios); cambiarCostos(datos.costosEditados ?? {}); }
      cambiarLugar(datos.lugar); cambiarVigencia(datos.vigencia);
      cambiarDescuento(datos.descuento); cambiarAnticipo(datos.anticipo);
      cambiarPaso(datos.paso);
      marcarRetomado(true);
    } else {
      try { localStorage.removeItem(claveBorrador); } catch { /* Almacenamiento opcional. */ }
    }
    ofrecer(null);
    activarGuardado(true);
  }

  function cambiosCatalogo(filas: LineaFormulario[]) {
    return filas.flatMap((linea) => {
      if (linea.servicioId === null) return [];
      const actual = servicios.find((servicio) => servicio.id === linea.servicioId);
      if (!actual) return [];
      const base = actual.precioBase === null ? "" : String(actual.precioBase);
      const cambioBase = linea.baseCatalogo !== undefined
        ? actual.precioBase !== linea.baseCatalogo
        : actual.precioBase !== null && base !== linea.precioBase;
      const cambioRango = actual.minimo !== linea.minimo || actual.maximo !== linea.maximo;
      return cambioBase || cambioRango ? [{ linea, actual, base, cambioBase, cambioRango }] : [];
    });
  }

  const cambios = cambiosCatalogo(oferta?.datos.lineas ?? lineas);
  const pendientes = lineas.filter((linea) => {
    const cantidad = Number(linea.cantidad);
    const precio = Number(linea.precioCobrado);
    if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > MAX_CANTIDAD) return true;
    if (!linea.precioCobrado || !Number.isInteger(precio) || precio < 0 || precio > MAX_PRECIO) return true;
    if (!linea.incluye.trim()) return true;
    if (linea.servicioId === null) return ![linea.descripcion, linea.unidad].every((valor) => valor.trim());
    return linea.precioBase === "";
  });

  const categorias = [...new Set(servicios.map((servicio) => servicio.categoria))];
  const consulta = prepararBusqueda(busqueda.trim());
  const visibles = servicios.filter((servicio) =>
    (categoria === null || servicio.categoria === categoria)
    && prepararBusqueda(servicio.nombre + " " + servicio.categoria).includes(consulta),
  );
  const totales = calcularTotales(lineas.map((linea) => ({
    cantidad: Number(linea.cantidad), precioCobrado: Number(linea.precioCobrado),
  })), Number(descuento), Number(anticipo));

  function irAlPaso(siguiente: "armar" | "cerrar") {
    cambiarPaso(siguiente);
    requestAnimationFrame(() => pasoActivo.current?.focus());
  }

  function avanzar() {
    if (pendientes.length) {
      cambiarAbiertas(pendientes.map((linea) => linea.clave));
      mostrarAvisoAgregados("Completa las líneas marcadas antes de continuar.");
      abrirPanel();
      requestAnimationFrame(() => document.getElementById(`detalle-linea-${pendientes[0].clave}`)?.focus());
    } else if (lineas.length) {
      mostrarPanel(false);
      irAlPaso("cerrar");
    }
  }

  function agregar(servicio?: ServicioCotizable) {
    const clave = siguienteClave.current++;
    cambiarLineas((actuales) => actuales.length >= 50 ? actuales : [...actuales, prepararLinea(clave, servicio)]);
    if (!servicio || servicio.precioBase === null) {
      cambiarAbiertas((actuales) => [...actuales, clave]);
      abrirPanel();
    }
  }

  function aplicarPlantilla(plantilla: Plantilla) {
    const disponibles = plantilla.lineas.flatMap(({ servicioId, cantidad }) => {
      const servicio = servicios.find((item) => item.id === servicioId);
      return servicio ? [{ servicio, cantidad }] : [];
    });
    if (!disponibles.length) {
      mostrarAvisoPlantilla("Los servicios de esta plantilla ya no están disponibles.");
      return;
    }
    if (lineas.length + disponibles.length > 50) {
      mostrarAvisoPlantilla("La plantilla supera el máximo de 50 líneas para esta cotización.");
      return;
    }
    const nuevas = disponibles.map(({ servicio, cantidad }) => prepararLinea(siguienteClave.current++, servicio, cantidad));
    cambiarLineas((actuales) => [...actuales, ...nuevas]);
    mostrarAvisoPlantilla(disponibles.length < plantilla.lineas.length
      ? "Plantilla agregada. Se omitieron los servicios fuera del catálogo."
      : "Plantilla agregada con los precios del catálogo.");
    const sinPrecio = nuevas.filter((linea) => !linea.precioCobrado);
    if (sinPrecio.length) {
      cambiarAbiertas((actuales) => [...actuales, ...sinPrecio.map((linea) => linea.clave)]);
      abrirPanel();
    }
  }

  function editar(clave: number, cambios: Partial<LineaFormulario>) {
    cambiarLineas((actuales) => actuales.map((linea) => linea.clave === clave ? { ...linea, ...cambios } : linea));
  }

  const costeo = admin && equipo ? lineas.map(l=>costosEditados[l.clave] ?? costoDesdeCatalogo(servicios.find(s=>s.id===l.servicioId))) : [];
  const presupuesto = admin && equipo ? estimarPresupuesto(lineas.map((l,i)=>({
    clave:l.servicioId ? "s"+l.servicioId : "l"+i, nombre:l.descripcion, cantidad:Number(l.cantidad),
    precio:Number(l.precioCobrado), costo:costeo[i],
  })),extrasCosto,Number(descuento),margen??20) : null;
  function editarCosto(clave:number,campo:keyof EdicionCosto,valor:string) {
    const destino = lineas.find(l=>l.clave===clave);
    cambiarCostos(prev=>({...prev,...Object.fromEntries(lineas.flatMap((l,i)=>
      l.clave===clave || (campo!=="unidad" && campo!=="responsable" && destino?.servicioId && l.servicioId===destino.servicioId)
        ? [[l.clave,{...costeo[i],[campo]:valor}]] : []))}));
  }
  const analisis = admin && !equipo ? evaluar(lineas, servicios.map(s=>({
    id:s.id,costoUnidad:s.costoUnidad??null,horas:s.horas??null,personas:s.personas??null,tarifa:s.tarifa??null,
  })), totales.total) : null;
  const objetivo = margen && analisis && !analisis.faltan ? ventaObjetivo(analisis.costo,margen) : null;
  return (
    <form className={paso === "armar" ? "space-y-4 pb-28" : "space-y-4"} onSubmit={(evento) => {
      evento.preventDefault();
      if (paso === "armar") {
        avanzar();
        return;
      }
      const boton = (evento.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
      const datos = new FormData(evento.currentTarget);
      if (admin && equipo) datos.set("costeo",JSON.stringify({ediciones:costeo,extras:extrasCosto}));
      datos.set("operacion", boton?.value ?? "guardar");
      datos.set("lineas", JSON.stringify(lineas));
      datos.set("descuento", descuento);
      datos.set("anticipo", anticipo);
      try {
        sessionStorage.setItem(guardadoPendiente, JSON.stringify({
          clave: claveBorrador, contenido: localStorage.getItem(claveBorrador),
          id: version?.id ?? null, revision: version?.revision ?? 0,
        }));
      } catch { /* Almacenamiento opcional. */ }
      startTransition(() => guardar(datos));
    }}>
      {oferta && <section className="panel space-y-3" aria-label="Borrador local encontrado">
        <p>Tienes una cotización sin guardar del {new Intl.DateTimeFormat("es-CO", {
          dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota",
        }).format(new Date(oferta.fecha))}.</p>
        <p>Este borrador solo está en este dispositivo. Toca Guardar borrador para conservarlo.</p>
        <div className="flex flex-wrap gap-2">
          <button className="boton" type="button" onClick={() => resolverBorrador(true)}>Retomar</button>
          <button className="secundario" type="button" onClick={() => resolverBorrador(false)}>Descartar</button>
        </div>
      </section>}
      {(oferta || retomado) && cambios.length > 0 && <section className="aviso space-y-2" aria-label="Cambios en el catálogo">
        <p>El catálogo cambió desde el borrador.</p>
        {cambios.map(({ linea, actual, base, cambioBase, cambioRango }) => <div key={linea.clave}>
          <p>{linea.descripcion}{cambioBase && `: base guardada ${linea.precioBase ? cop(Number(linea.precioBase)) : "por acordar"} · base actual ${base === "" ? "por acordar" : cop(Number(base))}`}{cambioRango && " · rango actualizado"}</p>
          {!oferta && !linea.id && <button type="button" className="secundario" onClick={() => editar(linea.clave, {
            precioBase: actual.precioBase === null ? linea.precioBase : base,
            minimo: actual.minimo, maximo: actual.maximo, baseCatalogo: actual.precioBase,
          })}>Actualizar referencia del catálogo</button>}
        </div>)}
      </section>}
      {!oferta && <>
      <ol aria-label="Pasos de la cotización" className="flex gap-2">
        <li className={paso === "armar" ? "etiqueta bg-carbon text-white" : "etiqueta border border-contorno"} aria-current={paso === "armar" ? "step" : undefined}>1. Armar</li>
        <li className={paso === "cerrar" ? "etiqueta bg-carbon text-white" : "etiqueta border border-contorno"} aria-current={paso === "cerrar" ? "step" : undefined}>2. Cerrar</li>
      </ol>

      {paso === "armar" ? <>
        <div aria-hidden={panel || undefined}>
          <section className="panel min-w-0 space-y-4">
            <h2 ref={pasoActivo} tabIndex={-1} className="subtitulo">Servicios del catálogo</h2>
            <label>Buscar servicio<input type="search" placeholder="Nombre o categoría" value={busqueda} onChange={(e) => buscar(e.target.value)} /></label>
            <div role="group" aria-label="Categorías" className="flex max-w-full gap-2 overflow-x-auto px-1 py-1 md:flex-wrap">
              {[null, ...categorias].map((opcion) => (
                <button key={opcion ?? "todas"} type="button" aria-pressed={categoria === opcion}
                  className={`shrink-0 whitespace-nowrap ${categoria === opcion ? "boton" : "secundario"}`}
                  onClick={() => cambiarCategoria(opcion)}>{opcion ?? "Todas"}</button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="enlace min-h-12 text-base" disabled={lineas.length >= 50} onClick={() => agregar()}><span aria-hidden="true">+</span> Agregar línea libre</button>

            </div>
            {plantillas.length > 0 && <details className="rounded-2xl border border-contorno px-3">
              <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Usar plantilla</summary>
              <ul className="grid gap-2 pb-3 sm:grid-cols-2">
                {plantillas.map((plantilla) => <li key={plantilla.id}>
                  <button type="button" className="secundario w-full break-words"
                    onClick={() => aplicarPlantilla(plantilla)}>{plantilla.nombre}</button>
                </li>)}
              </ul>
            </details>}
            {avisoPlantilla && <p role="status">{avisoPlantilla}</p>}
            {lineas.length >= 50 && <p className="aviso">Llegaste al máximo de 50 líneas.</p>}
            {visibles.length === 0 && <p className="text-piedra">No hay servicios que coincidan con la búsqueda.</p>}
            <ul className="grid gap-2 lg:grid-cols-2">
              {visibles.map((servicio) => <li key={servicio.id} className="min-w-0">
                <button type="button" disabled={lineas.length >= 50} onClick={() => agregar(servicio)}
                  className="flex min-h-20 w-full items-center justify-between gap-2 rounded-2xl border border-contorno bg-papel p-3 text-left hover:border-musgo hover:bg-menta disabled:opacity-50">
                  <span className="grid min-w-0 gap-1">
                    <span className="break-words font-semibold">{servicio.nombre}</span>
                    {servicio.incluye && <span className="break-words text-sm text-piedra">{servicio.incluye}</span>}
                    <span className="font-medium text-terracota tabular-nums">{servicio.precioBase === null ? "Precio por acordar" : cop(servicio.precioBase) + " / " + servicio.unidad}</span>

                  </span>
                  <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-menta text-xl text-musgo">+</span>
                </button>
              </li>)}
            </ul>
          </section>
        </div>
        {panel && <dialog ref={dialogo} id="agregados" className="agregados-dialog" aria-modal="true" aria-label="Agregados a la cotización"
          onCancel={(evento) => { evento.preventDefault(); mostrarPanel(false); }}
          onClick={(evento) => {
            if (evento.target !== evento.currentTarget) return;
            const rect = evento.currentTarget.getBoundingClientRect();
            if (evento.clientY < rect.top || evento.clientX < rect.left || evento.clientX > rect.right) mostrarPanel(false);
          }}>
          <header className="flex shrink-0 items-center justify-between gap-2 border-b border-contorno px-4 py-2">
            <h2 ref={tituloPanel} id="titulo-agregados" tabIndex={-1} className="subtitulo">Agregados ({lineas.length})</h2>
            <button type="button" className="secundario min-w-12" aria-label="Cerrar agregados" onClick={() => mostrarPanel(false)}>Cerrar</button>
          </header>
          {lineas.length === 0 && <p className="px-4 py-3 text-piedra">Cierra este panel y toca un servicio para agregarlo.</p>}
          <ul ref={listaPanel} className="agregados-lista min-h-0 overflow-y-auto overscroll-contain divide-y divide-contorno px-4">
            {lineas.map((linea, indice) => (
              <li key={linea.clave} id={`linea-${linea.clave}`} className="min-w-0">
                <EditorLinea linea={linea} indice={indice} incompleta={pendientes.includes(linea)}
                  pedirBase={linea.servicioId !== null && !linea.id && servicios.some((servicio) => servicio.id === linea.servicioId && servicio.precioBase === null)}
                  abierto={abiertas.includes(linea.clave)}
                  alternar={() => cambiarAbiertas((actuales) => actuales.includes(linea.clave) ? actuales.filter((clave) => clave !== linea.clave) : [...actuales, linea.clave])}
                  editar={(cambios) => editar(linea.clave, cambios)}
                  quitar={() => quitarLinea(linea, indice)} />
              </li>
            ))}
          </ul>
          <footer className="agregados-pie space-y-2 border-t border-contorno bg-crema px-4 pt-2">
            {(avisoAgregados || quitada) && <div className="flex items-center justify-between gap-2">
              <p role="status" className="text-sm text-piedra">{avisoAgregados}</p>
              {quitada && <button type="button" id="deshacer-quitada" className="enlace min-h-12 shrink-0" disabled={lineas.length >= 50} onClick={deshacerQuitar}>Deshacer</button>}
            </div>}
            <div className="flex items-center justify-between gap-2">
              <output aria-label="Total de agregados" className="min-w-0 break-words tabular-nums"><span className="block text-sm text-piedra">Total</span><strong>{cop(totales.total)}</strong></output>
              <button type="button" className="boton shrink-0" disabled={!lineas.length} onClick={avanzar}>Siguiente</button>
            </div>
          </footer>
        </dialog>}
        <div aria-hidden={panel || undefined} className="barra-cotizacion fixed inset-x-0 bottom-0 z-40 border-t border-contorno bg-crema pt-2">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-1.5 px-2 sm:gap-3 sm:px-8">
            <div className="min-w-0">
              <p className="text-piedra">Total</p>
              <output className="block text-base font-semibold leading-tight tabular-nums wrap-anywhere sm:precio" aria-label="Total de la cotización">{cop(totales.total)}</output>
            </div>
            <button type="button" className="secundario shrink-0 px-2!" aria-expanded={panel} aria-haspopup="dialog" aria-controls={panel ? "agregados" : undefined} onClick={abrirPanel}>Agregados ({lineas.length})</button>
            <button type="submit" className="boton shrink-0 px-3!" disabled={!lineas.length}>Siguiente </button>
          </div>
        </div>
      </> : <div className="grid gap-4 md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] md:items-start">
        <fieldset disabled={pendiente} className="panel min-w-0 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 ref={pasoActivo} tabIndex={-1} className="subtitulo">Cliente y evento</h2>
            <button type="button" className="secundario" onClick={() => irAlPaso("armar")}>Volver a Armar</button>
          </div>
          <p className="text-piedra">El nombre y el teléfono son necesarios para guardar o emitir.</p>
          <div className="grid gap-3 lg:grid-cols-2">
            <label>Nombre del cliente<input name="cliente" required maxLength={100} value={cliente} onChange={(e) => cambiarCliente(e.target.value)} /></label>
            <label>Teléfono colombiano<input name="telefono" type="tel" placeholder="300 123 4567" required maxLength={40} value={telefono} onChange={(e) => cambiarTelefono(e.target.value)} /></label>
            <label>{equipo ? "Fecha y hora del evento" : "Fecha y hora del evento (opcional)"}<input name="fechaEvento" type="datetime-local" aria-describedby={!fechaEvento ? "estado-fecha-evento" : undefined} value={fechaEvento} onChange={(e) => cambiarFechaEvento(e.target.value)} />
              {!fechaEvento && <span id="estado-fecha-evento" className="block text-sm font-normal text-piedra">Fecha por definir</span>}
            </label>
          </div>
          <p className="text-piedra">{vigencia === vigenciaInicial ? "Válida 7 días" : vigencia ? `Válida hasta el ${fechaColombia(vigencia)}` : "Vigencia pendiente"}</p>
          {equipo && <label>Lugar del evento<input name="lugar" maxLength={200} value={lugar} onChange={e=>cambiarLugar(e.target.value)}/></label>}
          <details>
            <summary className="enlace flex min-h-12 items-center">Más datos</summary>
            {equipo ? <>
              <label>Montaje (si se sabe)<input name="montajeEvento" type="datetime-local" value={montajeEvento} onChange={e=>cambiarMontaje(e.target.value)}/></label>
              <label>Fin del desmontaje (si falta, la franja queda provisional)<input name="desmontajeEvento" type="datetime-local" value={desmontajeEvento} onChange={e=>cambiarDesmontaje(e.target.value)}/></label>
              <div className="grid gap-3 lg:grid-cols-2">
                <label>Traslado antes (min)<input name="trasladoAntesMin" type="number" inputMode="numeric" min={0} max={720} step={1} required value={trasladoAntesMin} onChange={e=>cambiarTrasladoAntes(e.target.value)}/></label>
                <label>Traslado después (min)<input name="trasladoDespuesMin" type="number" inputMode="numeric" min={0} max={720} step={1} required value={trasladoDespuesMin} onChange={e=>cambiarTrasladoDespues(e.target.value)}/></label>
              </div>
              <p className="text-sm text-piedra">Estos minutos se usan para revisar cruces en la agenda. No cambian la hora de la fiesta.</p>
            </> : <label>Lugar del evento (opcional)<input name="lugar" maxLength={200} value={lugar} onChange={(e) => cambiarLugar(e.target.value)} /></label>}
            <label>Válida hasta<input name="vigencia" type="date" value={vigencia} onChange={(e) => cambiarVigencia(e.target.value)} /></label>
          </details>
          <div className="grid gap-3 border-t border-contorno pt-4 lg:grid-cols-2">
            <CampoDinero etiqueta="Descuento (COP)" valor={descuento} cambiar={cambiarDescuento} />
            <CampoDinero etiqueta="Anticipo solicitado (COP)" valor={anticipo} cambiar={cambiarAnticipo} />
            <div role="group" aria-label="Atajos de anticipo" className="flex flex-wrap gap-2 lg:col-span-2">
              {[25, 50, 75].map((porcentaje) => {
                const sugerido = Math.round(totales.total * porcentaje / 100);
                return <button key={porcentaje} type="button" className="secundario" disabled={sugerido < 0 || sugerido > MAX_PRECIO}
                  aria-label={`Anticipo del ${porcentaje} %`} onClick={() => cambiarAnticipo(String(sugerido))}>{porcentaje} %</button>;
              })}
            </div>
          </div>
        </fieldset>
        <section className="panel min-w-0 space-y-4 bg-papel">
          <h2 className="subtitulo">Resumen</h2>
          <dl className="space-y-2 tabular-nums">
            <div className="flex justify-between gap-2"><dt>Subtotal</dt><dd>{cop(totales.subtotal)}</dd></div>
            <div className="flex justify-between gap-2"><dt>Descuento</dt><dd>{cop(Number(descuento))}</dd></div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-contorno pt-3"><dt className="font-semibold">Total</dt><dd className="precio">{cop(totales.total)}</dd></div>
            <div className="flex justify-between gap-2"><dt>Saldo previsto</dt><dd>{cop(totales.saldo)}</dd></div>
          </dl>
          {admin && (presupuesto ? <PresupuestoEditor filas={lineas.map((l,i)=>({clave:l.clave,nombre:l.descripcion,costo:costeo[i]}))}
            extras={extrasCosto} responsables={responsables} setExtra={cambiarExtrasCosto} cambiar={editarCosto} estimado={presupuesto}/> : analisis && <details>
            <summary className="flex min-h-12 items-center font-semibold text-musgo">
              {analisis.faltan ? "Costos incompletos" : analisis.utilidad <= 0 || (objetivo !== null && objetivo>totales.total) ? "Bajo margen" : "Ver margen privado"} ▾
            </summary>
            <p>Solo para ti · {analisis.jornadas} horas de trabajo en total</p>
            <p>Costo conocido {cop(analisis.costo)}</p>
            {analisis.faltan ? <p>Faltan costos de catálogo o líneas libres. No se puede asegurar la ganancia.</p> :
              <p>Resultado estimado {cop(analisis.utilidad)} {analisis.margen && " · "+analisis.margen+" %"}</p>}
            {objetivo !== null && <p>Venta para un margen del {margen} % · {cop(objetivo)}</p>}
            {objetivo !== null && objetivo>totales.total && <p>Faltan {cop(objetivo-totales.total)} para tu meta.</p>}
            <p>Incluye materiales, transporte y gastos proporcionales en el costo unitario. El anticipo no aumenta la ganancia.</p>
          </details>)}
          {error && <p role="alert" className="error">{error}</p>}
          <div className="grid gap-2">
            <button className="boton" disabled={pendiente} value="emitir">{pendiente ? "Guardando…" : "Emitir y generar PDF"}</button>
            <button className="secundario" disabled={pendiente} value="guardar">Guardar borrador</button>
          </div>
        </section>
      </div>}
      </>}
    </form>
  );
}
