import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile, readdir, rm } from "node:fs/promises";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, basename } from "node:path";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const d = await mkdtemp(join(tmpdir(),"fiestas-respaldo-oci-"));
const base = join(d,"origen.sqlite");
const pdfs = join(d,"pdfs");
const respaldo = join(d,"copias");
const bucket = join(d,"almacen-ficticio");
const mock = join(d,"bin");
const log = join(d,"oci.jsonl");
const identidad = join(d,"identidad.age");
const codigo = "f".repeat(32);
const pdf = Buffer.from("%PDF-1.4\nArchivo sintético verificado");
const hash = createHash("sha256").update(pdf).digest("hex");
try {
  await mkdir(pdfs); await mkdir(mock); await mkdir(bucket);
  await writeFile(join(pdfs,codigo+".pdf"),pdf);
  await writeFile(join(pdfs,codigo+".publico.pdf"),pdf);
  const logo = join(d,"logo.png");
  await writeFile(logo,Buffer.from("logo de prueba"));
  const config = join(d,"config.json");
  await writeFile(config,'{"marca":"Demo"}');
  execFileSync("age-keygen",["-o",identidad],{stdio:"pipe"});
  const publica=execFileSync("age-keygen",["-y",identidad],{encoding:"utf8"}).trim();
  const db=new DatabaseSync(base);
  try {
    for(const m of (await readdir("prisma/migrations",{withFileTypes:true})).filter(x=>x.isDirectory()).map(x=>x.name).sort()) {
      db.exec(await readFile(join("prisma","migrations",m,"migration.sql"),"utf8"));
    }
    db.exec(`
      INSERT INTO Usuario (id,nombre,login,pinHash,rol) VALUES (1,'Demo','demo','falso','ADMIN');
      INSERT INTO Cotizacion (id,creadorId) VALUES (1,1);
      INSERT INTO Version (id,cotizacionId,numero,cliente,telefono,lugar,vigencia,descuento,anticipo,codigoPDF,sha256PDF,sha256PDFPublico)
        VALUES (1,1,1,'Cliente ficticio','Sin número','Sin dirección','2099-01-01',0,400000,'${codigo}','${hash}','${hash}');
      UPDATE Cotizacion SET versionAceptadaId=1 WHERE id=1;
      INSERT INTO Linea (id,versionId,orden,descripcion,unidad,incluye,cantidad,precioCobrado,fuera_de_rango)
        VALUES (1,1,1,'Muestra','evento','Demo',1,2000000,0);
      INSERT INTO CargoFiesta (id,cotizacionId,beneficiario,concepto,monto,creadoPorId)
        VALUES (1,1,'Sonido ficticio','Servicio',300000,1), (2,1,'Flores ficticias','Material',200000,1);
      INSERT INTO MovimientoFiesta (id,clave,cotizacionId,cargoId,tipo,monto,medio,persona,fecha,creadoPorId,reversaDeId)
        VALUES
          (1,'1',1,NULL,'cobro',400000,'Efectivo','Demo','2098-01-01',1,NULL),
          (2,'2',1,NULL,'cobro',80000,'Efectivo','Demo','2098-01-02',1,NULL),
          (3,'3',1,1,'pago',90000,'Efectivo','Sonido ficticio','2098-01-02',1,NULL),
          (4,'4',1,2,'pago',60000,'Efectivo','Flores ficticias','2098-01-02',1,NULL),
          (5,'reversa:4',1,2,'pago',60000,'Efectivo','Flores ficticias','2098-01-03',1,4),
          (6,'6',1,2,'pago',25000,'Efectivo','Flores ficticias','2098-01-03',1,NULL);
    `);
  } finally {db.close();}
  await writeFile(join(mock,"oci"),`#!${process.execPath}
const fs=require("node:fs"), path=require("node:path"), args=process.argv.slice(2), env=process.env;
const get=k=>args[args.indexOf(k)+1]; const file=get("--file"); const tipo=args.indexOf("os");
if (tipo<0) {
  fs.appendFileSync(env.MOCK_LOG,get("--metric-data")+"\\n"); process.exit(0);
}
if(args[tipo+1]==="bucket") {
  console.log(env.MOCK_PUBLIC==="1"?"ObjectRead":"NoPublicAccess"); process.exit(0);
}
if(get("--bucket-name")!==env.FIESTAS_OCI_BUCKET) process.exit(9);
const remoto=path.join(env.MOCK_BUCKET,get("--name"));
if (args[tipo+2]==="put") fs.copyFileSync(file,remoto,fs.constants.COPYFILE_EXCL);
else if (args[tipo+2]==="get") {
  fs.copyFileSync(remoto,file);
  if (env.MOCK_CORRUPTO==="1") fs.appendFileSync(file,"corrupto");
} else process.exit(8);
`,{mode:0o700});
  const env={...process.env,PATH:mock+":"+process.env.PATH,
    DATABASE_URL:"file:"+base,FIESTAS_PDF_DIR:pdfs,FIESTAS_LOGO_PDF:logo,FIESTAS_CONFIG_PDF:config,
    FIESTAS_AGE_RECIPIENT:publica,FIESTAS_RESPALDO_REMOTO:"1",FIESTAS_OCI_NAMESPACE:"test",
    FIESTAS_OCI_BUCKET:"bucket-ficticio-tia",FIESTAS_OCI_REGION:"us-ficticia-1",
    FIESTAS_OCI_NEGOCIO:"tia",FIESTAS_OCI_METRIC_COMPARTMENT:"prueba",MOCK_LOG:log,MOCK_BUCKET:bucket};
  execFileSync("bash",["deploy/dual/salud-copia.sh"],{env});
  execFileSync("bash",["deploy/dual/copiar.sh"],{env});
  const objeto=(await readFile(join(respaldo,".ultimo-verificado"),"utf8")).trim();
  assert.equal(basename(objeto),objeto);
  assert.deepEqual(await readdir(bucket),[objeto]);
  const remoto=await readFile(join(bucket,objeto),"utf8");
  assert.ok(remoto.startsWith("age-encryption.org/v1\n"));
  assert.ok(!remoto.includes("Flores ficticias"));
  const salida=join(d,"restaurada");
  execFileSync("bash",["deploy/dual/restaurar-oci.sh",objeto,identidad,salida],{env});
  assert.deepEqual(await readFile(join(salida,"pdfs",codigo+".pdf")),pdf);
  assert.equal(await readFile(join(salida,"configuracion-pdf.json"),"utf8"),'{"marca":"Demo"}');
  assert.equal(await readFile(join(salida,"logo-pdf"),"utf8"),"logo de prueba");
  const finanzas=execFileSync(process.execPath,["scripts/respaldo-finanzas.mjs",base],{encoding:"utf8"});
  assert.equal(await readFile(join(salida,"finanzas.json"),"utf8"),finanzas);
  assert.equal(JSON.parse(finanzas).tablas.movimientos.filas,6);
  const restaurada=new DatabaseSync(join(salida,"copia.sqlite"),{readOnly:true});
  try {
    const porPersona=restaurada.prepare(`SELECT a.beneficiario,
      a.monto-SUM(CASE WHEN m.reversaDeId IS NULL THEN m.monto ELSE -m.monto END) AS saldo
      FROM CargoFiesta a JOIN MovimientoFiesta m ON m.cargoId=a.id GROUP BY a.id ORDER BY a.id`).all();
    assert.deepEqual(porPersona.map(e=>[e.beneficiario,e.saldo]),[["Sonido ficticio",210000],["Flores ficticias",175000]]);
  } finally {restaurada.close();}
  assert.notEqual(spawnSync("bash",["deploy/dual/copiar.sh"],{env:{...env,MOCK_CORRUPTO:"1"}}).status,0);
  assert.notEqual(spawnSync("bash",["deploy/dual/copiar.sh"],{env:{...env,MOCK_PUBLIC:"1"}}).status,0);
  assert.equal((await readFile(join(respaldo,".ultimo-verificado"),"utf8")).trim(),objeto);
  const metricas=(await readFile(log,"utf8")).trim().split("\n").map(l=>JSON.parse(l)[0]);
  assert.deepEqual(metricas.map(m=>[m.name,m.datapoints[0].value]),[
    ["BackupHealthy",0],["BackupHealthy",1],["BackupFailure",1],["BackupFailure",1],
  ]);
  console.log("OK: OCI simulado, age real, fallo remoto y público, restauración con cobros, pagos, reversa y saldos.");
} finally { await rm(d,{recursive:true,force:true}); }
