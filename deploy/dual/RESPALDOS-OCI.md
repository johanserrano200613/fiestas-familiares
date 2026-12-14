# Respaldo remoto cifrado para Serrano’s y Happy Day

La implementación no crea recursos ni habilita facturación. Antes de activarla,
verifica el costo y la cuota de Object Storage Standard, uso de red, Monitoring y
Notifications de la cuenta elegida. No se necesitan direcciones públicas del bucket.

## Configuración por negocio

Crea dos [buckets privados](https://docs.oracle.com/en-us/iaas/Content/Object/Tasks/managingbuckets_topic-To_change_the_visibility_of_a_bucket.htm)
de OCI Object Storage Standard, en compartimentos adecuados. Sus nombres deben
terminar en `-tia` y `-hermana`. Usa reglas de ciclo de vida de 30 días, o la
retención aprobada por el dueño, en el bucket. No otorgues al proceso permiso de
borrar objetos ni acceso a los archivos públicos. La verificación requiere leer
la configuración del bucket y acceder solo a sus propios objetos.

Usa credenciales separadas por negocio si quieres negar acceso de uno al otro:
identidades IAM distintas, archivos de configuración/llaves de API que solo pueda
leer el usuario Linux del negocio, permiso para crear y leer objetos de su propio
bucket y para publicar métricas en el compartimento designado. Usa, fuera de la
VM, una tercera identidad de solo lectura para restaurar. Si usas
`instance_principal`, ambos procesos de la misma VM comparten esa identidad
y el aislamiento IAM entre los dos procesos **no** lo proporciona OCI. El script
de todas formas separa los archivos y exige el bucket correcto por sufijo.

Agrega esto al EnvironmentFile de cada negocio, **sin subirlo al repositorio**:

```dotenv
FIESTAS_RESPALDO_REMOTO=1
FIESTAS_OCI_NEGOCIO=tia
FIESTAS_OCI_REGION=<region-oci>
FIESTAS_OCI_NAMESPACE=<namespace-de-object-storage>
FIESTAS_OCI_BUCKET=fiestas-respaldo-tia
FIESTAS_OCI_METRIC_COMPARTMENT=<ocid-del-compartimento-de-monitoring>
FIESTAS_OCI_AUTH=api_key
FIESTAS_OCI_CONFIG_FILE=/var/lib/fiestas/tia/oci/config
FIESTAS_OCI_PROFILE=DEFAULT
```

Repite para `hermana` con su bucket y credencial. El modo dual conserva la
clave pública de `age`; la privada queda fuera de la VM. El host necesita Node
24, OCI CLI, Python 3, `age`, GNU tar y flock. El job de las 03:15, hora de
Colombia, toma un snapshot SQLite, verifica los PDF, crea un manifiesto
financiero, cifra localmente y sube solo el archivo cifrado. Relee sus bytes y
compara SHA-256; la subida sin confirmación **no** vale como respaldo sano. Esto
implica una descarga por copia para la verificación; revisa el costo y el tiempo
con el tamaño esperado. No comparten archivos ni bases entre negocios.

Con autorización y primero con datos ficticios, instala/reinstala los units del
repo (también los instala `configurar.sh`), recarga systemd e inicia:

```sh
sudo systemctl enable --now copia@tia.timer copia@hermana.timer
sudo systemctl enable --now salud-copia@tia.timer salud-copia@hermana.timer
sudo systemctl start copia@tia copia@hermana
sudo journalctl -u copia@tia -u copia@hermana -n 40
```

## Alertas que llegan al dueño si la VM se cae

Crea un tema OCI Notifications dedicado a respaldos y una suscripción **por
correo al buzón verificado de Johan** (no a clientes ni responsables de eventos).
El titular debe confirmar la suscripción. Ajusta las alarmas de [OCI Monitoring](https://docs.oracle.com/en-us/iaas/Content/Monitoring/Tasks/create-alarm-absence.htm)
en el namespace personalizado `fiestas_backup`, dimensión `negocio=tia` o
`hermana`. Configura por separado para que el aviso identifique el negocio:

- `BackupFailure[5m]{negocio = "tia"}.max() > 0`: fallo explícito de backup.
- `BackupHealthy[5m]{negocio = "tia"}.min() < 1`: un heartbeat comprueba que se
  verificó una copia en las últimas 26 horas. Si no, reporta cero. Tras configurar
  la primera copia espera el primer dato válido antes de probar la alarma.
- `BackupHealthy[5m]{negocio = "tia"}.groupBy(negocio).absent(72h)`, con retraso
  de disparo de 15 minutos: no llegaron heartbeats; OCI avisa aunque la VM o
  su red estén apagadas. Repite para hermana. Los heartbeats se publican cada
  cinco minutos. Los 15 minutos son el retraso configurado (la ventana de
  evaluación, la ingestión y la entrega pueden añadir tiempo).
  `72h` es el período máximo que OCI permite seguir evaluando esa emisión
  ausente; no es el retraso de disparo. Configura repetición cada 60 minutos.
  Si llega un mensaje `RESET`, no lo tomes como recuperación: exige que vuelvan
  a aparecer puntos `BackupHealthy = 1`. Ver
  [comportamiento del período de ausencia](https://docs.oracle.com/en-us/iaas/Content/Monitoring/Concepts/monitoringoverview.htm#absence-alarm-example).
  El endpoint del script corresponde al dominio comercial OCI.

En la consola, elige **Monitoring → Alarm Definitions → Create Alarm →
Switch to Advanced Mode**. Selecciona el compartimento de la métrica, pega
la consulta, fija el retraso y la repetición, selecciona el tema en
**Destinations** y guarda. Espera la suscripción activa y verifica que
aparezca BackupHealthy para cada negocio antes de simular la ausencia.

Dirige las tres alarmas al tema. Prueba una copia sana, un fallo controlado
y detén temporalmente el timer de salud de la **instancia de prueba** para
verificar que llega el correo. Retómalo después y valida la recuperación.
La CLI y el monitor no reciben montos, datos de clientes ni claves en el mensaje.

## Restaurar sin tocar producción

Desde un equipo separado, selecciona el bucket del negocio, la identidad de
solo lectura y el nombre del objeto del que se va a restaurar. Asegúrate de que
el directorio de destino **no exista** y no sea ningún directorio de producción:

```sh
bash deploy/dual/restaurar-oci.sh NOMBRE_DE_OBJETO RUTA_LLAVE_AGE DIRECTORIO_NUEVO
```

El script comprueba bucket privado, SHA-256 del cifrado, descifra, valida
entradas permitidas, integridad SQLite y huellas del PDF, y compara lo restaurado
con el manifiesto elaborado desde el snapshot de origen. El manifiesto cubre el
detalle de todos los movimientos (incluidas reversas), cargos y saldos derivados
por fiesta y beneficiario, sin publicar sus contenidos. Verifica también
visualmente el catálogo/PDF y los saldos de una fiesta de ejemplo en el entorno
aislado. Nunca conectes ese entorno restaurado a producción ni le actives avisos.

Prueba reproducible (OCI totalmente simulado; `age` real; sin correo ni red):

```sh
node scripts/prueba-respaldo-oci.mjs
```


## Prueba de aceptación en un bucket real (pendiente de acceso)

No hace falta aprovisionar ni medir la VM de producción para esta prueba. Se
puede ejecutar desde una máquina aislada con OCI CLI y `age`, usando un
compartimento de pruebas, un bucket Standard privado con sufijo `-tia` o
`-hermana`, una credencial de escritura limitada a ese bucket y otra de lectura
para restaurar. Usa una clave temporal y solo datos sintéticos; no uses bases,
PDF, claves ni credenciales de producción. Confirma que el tema de prueba
notifica solo a la persona que aceptó recibir las alertas.

1. Carga en el entorno de prueba una fiesta con un abono del cliente, dos pagos
   parciales a proveedores y una reversa. Registra saldos esperados y el
   SHA-256 del PDF de ejemplo.
2. Ejecuta la copia remota y comprueba bucket privado, existencia del objeto
   cifrado, descarga y SHA-256. Comprueba el primer `BackupHealthy = 1` en
   Metrics Explorer para habilitar la prueba de ausencia de esa serie.
3. Restaura en un directorio nuevo con la credencial de solo lectura; compara
   cobros, pagos, reversa, saldos y PDF con los valores de origen. Comprueba que
   la identidad del otro negocio no pueda leer ese bucket.
4. Detén el heartbeat durante la ventana de prueba, confirma el aviso real de
   ausencia y vuelve a iniciarlo. Comprueba puntos `1` y la recuperación
   antes de retirar reglas, alarmas y recursos de prueba por medio del
   administrador.
5. Guarda como evidencia: hora/duración, tamaño, SHA-256, resultado de restore
   y de alertas. No guardes claves ni datos personales en el registro.

**Estimación, no ejecución:** con acceso IAM, herramientas y suscripción
confirmada, reserva 45–60 minutos incluyendo la espera de la alarma; el tiempo
de recuperación de acceso no es estimable. Un objeto de hasta 10 MiB requiere
hasta 10 MiB almacenados y ~20 MiB de descarga para verificar y restaurar, sin
contar reintentos. La prueba puede costar USD 0 si queda dentro de la cuota
disponible de la cuenta. Según [Oracle Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm),
Always Free sin prueba activa incluye 20 GB combinados de Object Storage y
50.000 solicitudes mensuales; Oracle publica 10 GB de Standard para cuentas
pagas o con créditos de prueba, además de cuotas de Monitoring, Notifications
y salida. Verifica plan, región, cuotas restantes y tarifas antes de crear
recursos. No actives facturación ni hagas una prueba pagada sin autorización.
