import assert from "node:assert/strict";
import { enviarTextoPiloto, EstadoBaileys } from "./baileys-avisos";

async function probar() {
  let llamadas=0;
  const enviar=async(jid:string,texto:string)=>{
    llamadas++;
    assert.equal(jid,"573001234568@s.whatsapp.net");
    assert.equal(texto,"Aviso ficticio");
    return "ref-ficticia";
  };
  assert.equal(await enviarTextoPiloto(enviar,"+573001234568","Aviso ficticio"),"ref-ficticia");
  await assert.rejects(enviarTextoPiloto(enviar,"123@g.us","No debe enviarse"),
    (e:unknown)=>e instanceof EstadoBaileys && !e.incierto);
  assert.equal(llamadas,1);
  await assert.rejects(enviarTextoPiloto(async()=>{throw Error("desconexión");},"+573001234568","prueba"),
    (e:unknown)=>e instanceof EstadoBaileys && e.incierto);
  await assert.rejects(enviarTextoPiloto(async()=>undefined,"+573001234568","prueba"),
    (e:unknown)=>e instanceof EstadoBaileys && e.incierto);
  console.log("Baileys: destinatario individual, referencia y fallos ambiguos verificados sin conexión.");
}
void probar().catch(e=>{ console.error(e); process.exitCode=1; });
