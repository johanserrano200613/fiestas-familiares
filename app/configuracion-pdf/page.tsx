import { exigirRol } from "../../lib/auth";
import { leerConfiguracionPDF } from "../../lib/configuracion-pdf";
import { FormularioConfiguracionPDF } from "./formulario";

export default async function PaginaConfiguracionPDF() {
  await exigirRol("ADMIN");
  const datos = await leerConfiguracionPDF();
  return (
    <section className="panel mx-auto max-w-xl space-y-5">
      <h1 className="titulo">Configuración del PDF</h1>
      <FormularioConfiguracionPDF datos={datos} />
    </section>
  );
}
