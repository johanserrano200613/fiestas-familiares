import { exigirRol } from "../../lib/auth";
import { leerConfiguracionPDF } from "../../lib/configuracion-pdf";
import { leerImagenesPDF } from "../../lib/imagenes-pdf";
import { FormularioConfiguracionPDF, FormularioImagenesPDF } from "./formulario";

export default async function PaginaConfiguracionPDF() {
  await exigirRol("ADMIN");
  const { logoPNG, ...datos } = await leerConfiguracionPDF();
  const imagenes = await leerImagenesPDF();
  return (
    <section className="panel mx-auto max-w-xl space-y-5">
      <h1 className="titulo">Configuración del PDF</h1>
      <FormularioConfiguracionPDF datos={datos} logoPropio={Boolean(logoPNG)} />
      <FormularioImagenesPDF sello={Boolean(imagenes.sello)} firma={Boolean(imagenes.firma)} />
    </section>
  );
}
