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
- `BackupHealthy[5m]{negocio = "tia"}.groupBy(negocio).absent()`, con retraso
  de disparo de 15 minutos: no llegaron heartbeats; OCI avisa aunque la VM o
  su red estén apagadas. Repite para hermana. Los heartbeats se publican cada
  cinco minutos. El endpoint del script corresponde al dominio comercial OCI.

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
