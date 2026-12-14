# Happy Day y Serrano’s

**[Publicación de los dos negocios en una VM](deploy/dual/README.md)**. Mismo código y dos bases, dominios, marcas y carpetas independientes. El resto de instrucciones de Google Cloud de esta guía conserva la alternativa para una sola instalación.

- **Individual** es el modo predeterminado. La propietaria entra como ADMIN y cotiza, guarda plantillas y comparte. Configura su marca en Menú → Configuración del PDF.
- **Equipo** se activa con FIESTAS_MODO=equipo. Crea cuentas de responsables y configura cada servicio. La versión aceptada con fecha permite enviar las tareas a Mis tareas con un toque. El buzón abierto se actualiza cada 30 segundos. No envía WhatsApp automático ni avisos con la web cerrada. La agenda indica rechazos y plazos vencidos al cumplirse 24 horas o al iniciar el evento, lo primero que ocurra.
- **Reserva** exige aceptación de todos y registro del anticipo o excepción del ADMIN. El anticipo indicado en el PDF es una solicitud. El registro al confirmar guarda quién, monto, método y fecha. No hay todavía contabilidad completa ni anulación de reservas confirmadas. Mientras una reserva esté activa no se puede sustituir la versión aceptada. Se bloquea el día colombiano completo para cada trabajador y cada identificador de equipo exclusivo. Usa identificadores consistentes. No hay control por cantidad de inventario.
- **Costos** en Catálogo → Editar → Costos internos y montaje. El costo unitario se multiplica por la cantidad. Suma personas × horas enteras × tarifa una vez por servicio distinto. Incluye el trabajo propio y prorratea transporte y otros gastos. Pon cero personas para un producto sin montaje. Un valor vacío indica incertidumbre. Con personal sin definir la coordinación solicita una persona por línea. Revisa personal y equipo antes de enviar, porque se toman del catálogo vigente. El precio del cliente queda congelado al emitir.
- **Margen** se calcula sobre la venta después de descuentos. FIESTAS_MARGEN es opcional. Para una meta del 20 % y un costo de 80.000 COP se sugiere vender a 100.000 COP. No cambia precios automáticamente. Una venta igual o inferior al costo conocido solo admite borrador. Si faltan costos o hay líneas libres se permite emitir con aviso, sin prometer rentabilidad. El desglose de costos queda fuera del PDF.
- **Verificación** mediante QR → Comprobar mi PDF. El navegador compara los bytes con las huellas de las dos copias. Verifica el dominio del negocio. En Más opciones se puede retirar la descarga pública. El QR sigue mostrando el registro. No se pueden retirar archivos ya descargados. Evita incluir información privada en descripciones.

Pruebas con Node 24 después de compilar, desde el directorio del proyecto y sin datos reales. Define CHROMIUM_BIN con la ruta del navegador para incluir las pruebas táctiles en ambos comandos.

```bash
npm run typecheck
node --import tsx scripts/prueba-negocios.ts
npm run test:e2e
```

Aplicación para cotizar decoración, sonido, luces, flores, fotografía y alquiler. El catálogo, las cotizaciones y sus versiones se guardan en SQLite con Prisma.

## Qué se construyó

1. **Acceso.** La tía entra a Nueva cotización. El admin también puede editar el catálogo. El responsable entra a Mis tareas. Las cuentas reales cambian su PIN temporal en el primer ingreso. El administrador puede restablecerlo desde Usuarios. El PIN se guarda como un hash con sal.
2. **Catálogo.** Cada servicio tiene unidad, qué incluye, responsable y precios editables. Activar o desactivar un servicio controla su disponibilidad para cotizar.
3. **Cotización.** El editor muestra el total mientras cambias cantidades, precios o descuento. Para un servicio del catálogo sin base, pide el precio base para esa cotización y el precio cobrado. En una línea libre solo pide el cobrado. El indicador `fuera_de_rango` queda guardado aunque decidas continuar.
4. **PDF y versiones.** El servidor genera el PDF de la versión emitida. Las revisiones se hacen en un borrador nuevo. La primera aceptación se registra en un toque. Reemplazarla requiere confirmación explícita. El historial guarda la versión, el usuario y la hora de Colombia. El anticipo del PDF es el solicitado. El registro de abonos adicionales corresponde a una fase posterior.

## Probar en tu computador

Necesitas Node.js 24, npm y una terminal Bash. Ejecuta esto una vez dentro de la carpeta del proyecto.

```bash
mkdir -p data
touch data/fiestas.sqlite
chmod 600 data/fiestas.sqlite
printf 'FIESTAS_URL_PUBLICA="http://localhost:3000"\nDATABASE_URL="file:%s/data/fiestas.sqlite"\n' "$PWD" > .env
npm ci
npm run db:migrate
npx prisma generate
npm run db:demo
npm run dev
```

Abre [localhost:3000](http://localhost:3000). Los usuarios y precios de abajo son para pruebas locales.

| Rol | Nombre | PIN de ejemplo |
|---|---|---|
| Tía | Tía | 123456 |
| Admin | Admin | 28461937 |
| Responsable | Sonido | 345678 |

1. Entra como **Tía**. En **Armar**, usa el buscador o los botones de categoría para encontrar los servicios. El total aparece al pie de la pantalla.
2. Agrega **Sonido para evento**. Prueba los botones **−** y **+** y toca **Editar precio** para cobrar **280000** por unidad. Aparece el aviso porque en el catálogo de ejemplo el mínimo es **300000**. Agrega **Arreglo floral** para ver cómo se piden los precios faltantes. Agrega una línea libre de transporte para probar un precio sin base.
3. Pulsa **Siguiente**. En **Cerrar**, agrega un nombre y el teléfono de prueba `300 123 4567`. La vigencia se precarga a siete días y se puede cambiar. Prueba un porcentaje de anticipo, guarda el borrador y luego ábrelo desde **Menú → Guardadas** para emitirlo. Descarga el PDF y revisa el total, descuento, anticipo solicitado, saldo previsto, vigencia y qué incluye cada línea. El teléfono aparecerá como `+573001234567`.
4. En **Compartir por WhatsApp** comprueba el mensaje prellenado con tu propio número de prueba. Para probar el archivo directo, entra en un celular usando la URL HTTPS del despliegue, pulsa **Compartir PDF** cuando aparezca y elige WhatsApp y el contacto. Si el navegador no comparte archivos, descarga el PDF y adjúntalo manualmente desde el chat abierto con **Compartir por WhatsApp**.
5. Pulsa **Marcar como enviada**, crea una versión nueva y cambia el precio. Emite la nueva e inspecciona ambos PDFs. Vuelve al historial y pulsa **Marcar como aceptada** en la versión que elijas.
6. Entra como **Admin**, abre **Menú → Catálogo** y verifica que la base del catálogo quedó igual al cambiar el precio de una cotización. Luego modifica el catálogo y comprueba que los PDFs emitidos mantienen sus montos anteriores. Entra como **Sonido** para verificar que solo abre Mis tareas. Usa **Usuarios** para asignar un PIN temporal de prueba a una cuenta y comprueba que debe cambiarlo al ingresar.

Para ejecutar la prueba automatizada usa una segunda terminal.

```bash
npx playwright install --only-shell chromium
npm run build
npm run test:e2e
```

La prueba usa su propia base SQLite temporal. Si tienes `pdftotext` instalado también comprueba los textos extraídos del PDF.

### Reglas del PIN

- Los PIN nuevos tienen de 6 a 12 dígitos. El rol ADMIN usa de 8 a 12. Se rechazan PIN de ejemplo, secuencias y patrones repetidos.
- Con una IP confiable se cuentan 5 fallos por pareja cuenta + IP en 5 minutos, 20 por IP en 5 minutos y 30 por cuenta en una hora. Sin IP confiable se aplica el límite por cuenta. Cada límite bloquea por **5, 15 y 60 minutos** al reincidir.
- Cambiar PIN requiere el PIN actual y cierra las demás sesiones. Restablecerlo desde **Usuarios** cierra todas las sesiones de esa cuenta y exige cambiar el PIN temporal al volver a entrar.

### Actualizar una base existente

Detén la app, ejecuta `node scripts/respaldo.mjs /ruta/fiestas.sqlite /ruta/fiestas-antes-de-actualizar.sqlite` y verifica que termine con «Copia SQLite verificada». Luego ejecuta `npm run db:migrate` y `npm run build` antes de volver a iniciar el servicio. La migración cierra las sesiones existentes y pide actualizar sus PIN en el próximo ingreso. Conserva la última aceptación que existía por cotización con los datos disponibles.

Con la base de demostración puedes volver a ejecutar `npm run db:demo` para actualizar las cuentas que aún tenían PIN de ejemplo.

## Plantillas de cotización

En una cotización guardada, abre **Más opciones → Guardar como plantilla** y
ponle un nombre. La plantilla guarda los servicios de catálogo y sus cantidades.
En **Nueva cotización → Usar plantilla** toca el nombre para agregar las líneas
con los precios vigentes. Puedes cambiar sus cantidades o precios como en
cualquier cotización. Los servicios desactivados se omiten con un aviso y los
que requieren confirmar precio siguen pendientes de revisión.

## Diseño del PDF de cotización

Entra como ADMIN y abre **Menú → Configuración del PDF** para editar el nombre,
el logo, la actividad, el contacto y las condiciones. El encabezado y el PDF
usan la misma configuración. En el mismo menú puedes cargar o quitar el sello
y la firma (PNG o JPEG, hasta 500 KB por imagen). Emite una nueva versión para
ver la configuración actual. Los documentos certificados conservan los archivos
guardados al emitir.

Las emisiones nuevas guardan una copia pública sin los campos de nombre,
teléfono y lugar del cliente. WhatsApp comparte el enlace `/c/{codigo}`, con
el botón **Ver o descargar PDF**. El QR conserva su enlace independiente en
`/verificar/{codigo}`. Ambas rutas comparten el límite por IP y el respaldo
incluye las dos copias del PDF.

La migración asigna enlaces a las versiones que ya tienen copia pública.
Para versiones sin copia pública, emite una nueva versión. Los enlaces
anteriores de verificación muestran el resumen. Para descargar el PDF,
comparte el enlace del cliente que aparece al enviar por WhatsApp.

Antes del despliegue, respalda SQLite y configura
`FIESTAS_URL_PUBLICA="https://cotizar.tudominio.com"` en `/opt/fiestas/app.env`.
En desarrollo puedes usar `http://localhost:3000`. Aplica `npm run db:migrate`
como el usuario `fiestas` durante la ventana de actualización. El servicio
guarda los PDF en `/var/lib/fiestas/pdfs`, y las imágenes del ADMIN en
`/var/lib/fiestas/imagenes-pdf.json`. En desarrollo se guardan en `data/`.

Después de emitir, descarga el PDF dos veces y compara los archivos con
`sha256sum`. Abre el QR sin iniciar sesión y comprueba número, versión, fecha,
total, vigencia y estado. Verifica que el nombre, teléfono y lugar del cliente
no aparezcan. El límite de la ruta es de 30 solicitudes por minuto por IP
cuando el proxy es confiable. Su contador vive en el proceso de la VM.

En la VM, añade `FIESTAS_CONFIG_PDF="/var/lib/fiestas/configuracion-pdf.json"`
a `/opt/fiestas/app.env` para conservar los cambios entre despliegues. El logo
incluido se puede sustituir mediante `FIESTAS_LOGO_PDF` con una ruta absoluta a
un PNG o JPEG accesible por el servicio. Para desarrollo, la configuración
se guarda por defecto en `data/configuracion-pdf.json`, excluido del repo.

Las fuentes del PDF se derivan de los WOFF2 de Serrano’s incluidos en
`public/serranos/`. Las licencias OFL están en ese mismo directorio.

## Despliegue en Google Compute Engine

### 1. Proyecto, presupuesto y VM

1. Crea un proyecto dedicado, vincula una cuenta de facturación y habilita Compute Engine y Cloud Storage. En **Facturación → Presupuestos y alertas**, crea un presupuesto mensual de **USD 1** filtrado al proyecto. Activa los avisos de gasto real al 50 % y 100 %, y verifica el correo de los destinatarios. El presupuesto envía alertas y el consumo puede seguir generando cargos. [Presupuestos de Google Cloud](https://cloud.google.com/billing/docs/how-to/budgets)
2. En **Compute Engine → Instancias de VM**, crea una VM **e2-micro**, aprovisionamiento **Standard** (no Spot), arquitectura x86-64 y Ubuntu Server **24.04 LTS**. Elige una zona de `us-central1`, `us-west1` o `us-east1`. El disco de arranque debe ser **Standard persistent disk (`pd-standard`) de 10 GB**. Añade en la misma zona un disco de datos independiente **`pd-standard` de 20 GB**, nombrado `fiestas-datos`, sin borrado automático al eliminar la VM. Los 30 GB-mes son el total de ambos discos y el tiempo gratuito de las e2-micro elegibles se comparte. [Límites gratuitos](https://cloud.google.com/free/docs/free-cloud-features)
3. Asigna **una IPv4 externa**. Una estática regional asociada a la VM evita cambios de DNS tras apagarla. Revisa el precio antes de reservarla y libera direcciones sobrantes. Según la tabla de red de Google, la franquicia de IPv4 de VM estándar es **una hora al mes por cuenta** y la tarifa publicada después es **USD 0,005/h** en uso. Una reservada sin recurso asociado puede costar **USD 0,01/h**. [Precios de direcciones externas](https://cloud.google.com/vpc/network-pricing#ipaddress)
4. Aplica a la VM una etiqueta de red como `fiestas-web`. En la VPC crea una regla de entrada con destino a esa etiqueta para **TCP 80/443 desde `0.0.0.0/0`** y otra para **TCP 22 desde tu IPv4 pública de administración en formato `/32`**. Revisa y elimina o restringe cualquier regla más amplia que también permita SSH a esa VM, como `default-allow-ssh` en una red dedicada. Si cambia tu IP, cambia el origen en la consola. Mantén 3000 sin regla pública. Usa una cuenta SSH sin acceso root directo y tu clave pública, mediante OS Login o las claves SSH de instancia según la política del proyecto.
5. Conserva abierta la primera sesión mientras verificas una segunda con tu llave. En `/etc/ssh/sshd_config.d/00-fiestas.conf` establece `PubkeyAuthentication yes`, `PasswordAuthentication no`, `KbdInteractiveAuthentication no` y `PermitRootLogin no`, cada directiva en su propia línea. Ejecuta `sudo sshd -t`, `sudo sshd -T` para revisar los valores efectivos y `sudo systemctl reload ssh`. Prueba de nuevo desde tu IP autorizada.
6. **Después de 2–3 días**, abre **Facturación → Informes** o **Tabla de costos**, filtra el proyecto y las fechas desde la creación, y agrupa por SKU. Busca **External IP** o **IP address** dentro de Compute Engine/VPC. Revisa **consumo, costo, créditos y total neto** para distinguir créditos promocionales de la franquicia. Si la fila aún no aparece, amplía la ventana y revisa de nuevo cuando se procese el uso.

### 2. Preparar Ubuntu y montar SQLite

- Instala `curl`, `ca-certificates`, `sqlite3`, `age`, `dnsutils` y `unattended-upgrades` con APT. Configura las [actualizaciones automáticas de seguridad de Ubuntu](https://documentation.ubuntu.com/server/how-to/software/automatic-updates/) mediante `sudo dpkg-reconfigure -plow unattended-upgrades`. Comprueba con `systemctl list-timers 'apt-daily*'` y `sudo unattended-upgrade --dry-run`.
- Instala **Node.js 24 para todo el sistema** desde los [binarios oficiales](https://nodejs.org/en/download), Linux x64. Verifica el archivo con los SHA256 publicados y extrae el paquete en `/usr/local` con `--strip-components=1`. Confirma `node --version` y `npm --version`. Instala Caddy desde su [repositorio oficial de paquetes](https://caddyserver.com/docs/install#debian-ubuntu-raspbian) y la [CLI de Google Cloud](https://cloud.google.com/sdk/docs/install#deb) por APT para los respaldos.
- Identifica el disco de datos con `lsblk -f` y `ls -l /dev/disk/by-id/google-*`. **Solo si es nuevo y está vacío**, inicialízalo con `sudo mkfs.ext4 /dev/disk/by-id/google-fiestas-datos`. Obtén el UUID con `sudo blkid /dev/disk/by-id/google-fiestas-datos`. Crea `/var/lib/fiestas` y añade a `/etc/fstab` una línea `UUID=TU_UUID /var/lib/fiestas ext4 defaults,nofail 0 2`. Ejecuta `sudo mount -a` y verifica con `findmnt /var/lib/fiestas`. La unidad exige que el disco esté montado antes de iniciar.
- Crea el usuario de sistema `fiestas` con su grupo (`sudo useradd --system --user-group --shell /usr/sbin/nologin fiestas`). Asigna el directorio montado con `sudo chown fiestas:fiestas /var/lib/fiestas` y modo `0700`. Crea `/opt/fiestas` y `/opt/fiestas/releases` con propietario de tu usuario de despliegue y modo `0755`. Crea `/opt/fiestas/app.env` con propietario root, grupo `fiestas`, modo `0640` y esta variable:

  ```dotenv
  DATABASE_URL="file:/var/lib/fiestas/fiestas.sqlite"
  ```

- Para una instalación nueva, la migración inicial creará el archivo SQLite. Para reutilizar una base, transfiere **una copia verificada** con `node scripts/respaldo.mjs BASE COPIA_NUEVA`, colócala con propietario `fiestas:fiestas` y modo `0600` antes de migrar. En ambas rutas, ejecuta las migraciones como `fiestas`.

### 3. Compilar fuera de la VM, publicar y volver atrás

**GitHub Actions → Paquete para la VM** compila en Ubuntu 24.04 x64 con Node 24 al actualizar `main`. Descarga el artefacto `fiestas-<commit>` de una ejecución verde y descomprime el ZIP exterior para obtener `fiestas.tar.gz`. El paquete incluye módulos nativos y herramientas de migración. El flujo solo publica el artefacto en GitHub. La llave SSH permanece en el equipo administrador.

Copia `deploy/fiestas.service` a `/etc/systemd/system/` como root y ejecuta `sudo systemctl daemon-reload`. Si tu usuario SSH requiere contraseña de sudo, autoriza solo los comandos necesarios mediante `sudo visudo -f /etc/sudoers.d/fiestas-publicar`, sustituyendo `DEPLOY` por su nombre:

```sudoers
DEPLOY ALL=(root) NOPASSWD: /usr/bin/systemctl restart fiestas.service, /usr/bin/systemctl stop fiestas.service
```

Desde tu equipo con el repositorio, publica el artefacto y comprueba la versión activa:

```bash
bash deploy/publicar.sh DEPLOY@IPV4 ./fiestas.tar.gz
ssh DEPLOY@IPV4 'readlink /opt/fiestas/app && systemctl is-active fiestas.service'
```

El script copia por SSH, cambia el enlace de la versión activa, reinicia el servicio y comprueba `/login` localmente. Si falla y había una versión activa, intenta restablecerla. Para volver manualmente:

```bash
bash deploy/publicar.sh DEPLOY@IPV4 volver
```

En la **primera instalación**, antes de hacer accesible Caddy, ejecuta en la VM:

```bash
cd /opt/fiestas/app
sudo -u fiestas bash -c 'umask 077 && npm run db:migrate'
sudo -u fiestas bash -c 'umask 077; read -rs -p "PIN temporal: " pin; echo; USUARIO_PIN="$pin" npm run db:usuario -- ADMIN Johan'
sudo systemctl enable --now fiestas.service
```

Comprueba primero el ingreso con una cuenta de prueba y configura las cuentas reales. Cuando una actualización incluya migraciones nuevas, haz un respaldo verificado y programa una ventana de mantenimiento. El script cambia el código y conserva SQLite. Verifica la compatibilidad del esquema antes de volver a código anterior. Si una migración es incompatible, la recuperación requiere restaurar explícitamente una copia y considerar las cotizaciones guardadas desde ese respaldo. En la VM conserva la versión activa y la anterior, y elimina manualmente otras versiones para controlar el espacio en disco.

**Alternativa de compilación en la VM.** Si no puedes usar el artefacto, prepara un directorio de compilación separado con el código, `build-essential` y `python3`. Comprueba `free -h`, `swapon --show` y `df -h /`. Si falta memoria, crea un archivo nuevo de swap de 2 GB en el disco de arranque: `sudo fallocate -l 2G /swap-fiestas`, `sudo chmod 600 /swap-fiestas`, `sudo mkswap /swap-fiestas` y `sudo swapon /swap-fiestas`. Ejecuta `npm ci`, `npm run build` con una base temporal y `bash deploy/empaquetar.sh /tmp/fiestas.tar.gz` en ese directorio. Verifica el código de salida del build y desactiva el swap temporal con `sudo swapoff /swap-fiestas` al terminar. Si el build sigue agotando memoria, usa el artefacto externo.

### 4. DNS y HTTPS

En el proveedor DNS de tu dominio, crea un registro **A** para el subdominio elegido (por ejemplo `cotizar.tudominio.com`) que apunte a la IPv4 de la VM. Usa modo **solo DNS** si el proveedor ofrece proxy y deja fuera registros AAAA que no apunten a esa VM. Si usas CAA, autoriza la CA que utilizará Caddy. Comprueba la resolución con `dig +short A cotizar.tudominio.com @8.8.8.8`.

Instala `deploy/Caddyfile` en `/etc/caddy/Caddyfile` y cambia `fiestas.example.com` por el nombre real. Ejecuta `sudo caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile` y `sudo systemctl enable --now caddy && sudo systemctl reload caddy`. Caddy obtiene y renueva el certificado con DNS y puertos 80/443 accesibles. Comprueba el resultado desde fuera con `curl -fsSI https://cotizar.tudominio.com/login` y abre el enlace desde datos móviles. En la VM, `sudo ss -ltnp` debe mostrar Next.js en **127.0.0.1:3000**. Caddy sobrescribe `X-Fiestas-IP` con la IP de la conexión y el servicio mantiene `FIESTAS_PROXY_CONFIABLE=1`. [HTTPS automático de Caddy](https://caddyserver.com/docs/automatic-https)

### 5. Copias cifradas en Google Cloud Storage

1. Crea un bucket dedicado **regional Standard** en `us-central1`, `us-west1` o `us-east1`, preferiblemente en la misma región que la VM. Activa acceso uniforme y prevención de acceso público. Aplica `deploy/retencion-gcs.json` con `gcloud storage buckets update gs://BUCKET --lifecycle-file=deploy/retencion-gcs.json --clear-soft-delete`. Mantén el versionado desactivado. Así los objetos pasan a eliminación a los 30 días sin sumar el período de borrado recuperable. La regla se aplica de forma asíncrona. [Ciclo de vida de objetos](https://cloud.google.com/storage/docs/lifecycle)
2. Adjunta una cuenta de servicio dedicada a la VM con alcance `cloud-platform` limitado por IAM. Otorga a esa cuenta **Storage Object Creator** (`roles/storage.objectCreator`) solo en el bucket. Da a tu usuario de restauración **Storage Object Viewer** en ese bucket. La VM usa la identidad adjunta y el equipo de restauración usa su propia sesión en `gcloud`.
3. En un equipo de administración, genera una identidad con `umask 077; age-keygen -o fiestas-privada.age` y obtén su clave pública con `age-keygen -y fiestas-privada.age`. Guarda la clave privada en un gestor de secretos y mantén una segunda copia cifrada fuera de la VM. **Solo la clave pública** se copia a `/etc/fiestas-respaldo.env`, junto con el nombre del bucket. Protege el archivo con propietario root y modo `0600`.

   ```dotenv
   FIESTAS_BACKUP_BUCKET=nombre-del-bucket
   FIESTAS_AGE_RECIPIENT=age1...
   ```

4. Instala `deploy/fiestas-respaldo.service` y `deploy/fiestas-respaldo.timer` en `/etc/systemd/system/`. Ejecuta `sudo systemctl daemon-reload`, `sudo systemctl start fiestas-respaldo.service` y revisa `sudo journalctl -u fiestas-respaldo.service -n 30`. Desde el equipo administrador lista `gs://BUCKET/sqlite/` con `gcloud storage ls` y verifica un objeto `.tar.gz.age`. Activa el temporizador con `sudo systemctl enable --now fiestas-respaldo.timer` y revisa `systemctl list-timers fiestas-respaldo.timer`. Corre a las **3:15 a. m. de Colombia**.
5. Al instalar y **cada mes**, ejecuta desde el equipo con acceso de lectura, `gcloud`, `age`, `tar` y Node.js 24:

   ```bash
   bash deploy/probar-restauracion.sh gs://BUCKET/sqlite/ARCHIVO.tar.gz.age /ruta/fiestas-privada.age
   ```

   Las copias nuevas incluyen `copia.sqlite`, los PDF referenciados por ese
   snapshot y, si existen, configuración, imágenes y logo personalizado. La
   prueba también admite los respaldos históricos `.sqlite.age` y comprueba
   la huella de cada PDF certificado. En una restauración real, descifra y
   extrae en un directorio temporal privado. Restaura juntos la base y el
   directorio `pdfs/`, con propietario `fiestas:fiestas` y sin acceso público.
   Copia los archivos de configuración e imágenes a sus rutas persistentes
   y reinstala el logo personalizado en la ruta de `FIESTAS_LOGO_PDF` si aplica.

   Comprueba que sale con código 0 y que los recuentos de cotizaciones y versiones son razonables para la fecha del respaldo. Registra la fecha y el nombre de la copia verificada. Para una recuperación real, descarga y descifra en un área protegida, comprueba `PRAGMA integrity_check`, detén la app, conserva la base anterior y sus auxiliares WAL/SHM fuera de la ruta activa, instala la copia como `fiestas.sqlite` con propietario `fiestas:fiestas` y permisos `0600`, aplica las migraciones compatibles y reinicia. Verifica una cotización y su PDF.

### 6. Costos a vigilar

| Concepto | Cómo evitar o limitar cargos |
| --- | --- |
| VM y discos | Usa una sola e2-micro elegible y 30 GB-mes totales de `pd-standard`. Evita discos Balanced/SSD, discos huérfanos, snapshots y licencias de imágenes premium. |
| IPv4 externa | Usa una sola IPv4 asociada y revisa su SKU tras 2–3 días. Libera reservas sobrantes. La IPv4 permanente puede superar el presupuesto de USD 1 por sí sola. |
| Tráfico saliente | Vigila el SKU de transferencia al compartir PDF y servir la web. El Free Tier de Compute Engine publica 1 GB mensual para destinos elegibles. Evita balanceadores, Cloud NAT y transferencias entre regiones para este despliegue. |
| Bucket de backups | Vigila los límites de 5 GB-mes Standard, 5.000 operaciones clase A y 50.000 clase B al mes en regiones elegibles. Usa una copia diaria y retención de 30 días. |
| DNS, dominio y registros | Usa el DNS incluido con tu proveedor de dominio si ya lo tienes. Revisa renovación del dominio, zonas de Cloud DNS y almacenamiento de registros de Cloud Logging. |
| Artefactos de GitHub Actions | Retención de 7 días. Revisa el almacenamiento si aumentan el tamaño del paquete o la frecuencia de los builds. |

El procedimiento requiere crear la VM, el bucket y el registro DNS en tu cuenta. Verifica los costos publicados y el consumo de la cuenta de facturación antes de usarlo con datos reales.

## Flujo nuevo para Serrano’s (rama de revisión)

En una **copia de prueba**, usa `FIESTAS_MODO=equipo` para Serrano’s. Tiene
una sola coordinación; las reservas anteriores se consultan en Agenda, solo
lectura. Happy Day sigue en modo individual. Para no enviar avisos a terceros
usa `FIESTAS_INTEGRACIONES=simular` (predeterminado). Respalda antes de migrar
producción.

En el cierre de una cotización, solo ADMIN abre **Costos privados**. Una
cotización bajo margen o con costos incompletos se puede emitir; el aviso
es únicamente para ADMIN. Usa 0
solo si un rubro no aplica. El costo de montaje se cuenta una vez por servicio.
En servicios repetidos se deben usar los mismos parámetros de montaje.
Carga costos reales de mano de obra y equipos antes de publicar el catálogo;
los precios de demostración no son precios del negocio. El objetivo inicial es
20 % sobre lo cobrado después del descuento; `FIESTAS_MARGEN` lo cambia.
El costo presupuestado incluye un colchón, pero eso no crea una deuda.

Al aceptar, abre la ficha privada **Plata de esta fiesta**. Agrega costos
acordados por persona; luego registra pagos parciales sobre cada costo y los
cobros del cliente. El anticipo histórico se muestra aparte, sin duplicarlo.
El cierre requiere conciliar cobros y pagos, y confirmar los costos reales.
Puede incluir uso de equipo propio como costo sin pago. Registra los turnos
por horario y usa el mismo nombre para la misma persona en distintas fiestas.
**Cobrar por WhatsApp** prepara el texto para el cliente, no envía ni cobra
dinero por su cuenta. No se usan correos para los avisos de equipo.

```bash
node --import tsx scripts/prueba-finanzas.ts
```

Los avisos y la agenda siguen el plan vigente, sin pedir respuesta al equipo.
Cruces, respuestas manuales y cancelaciones conservan su historial.
Los cancelados no se cobran; cualquier devolución se registra después de
hacerla fuera del cotizador. Consulta [Respaldos privados OCI](deploy/dual/RESPALDOS-OCI.md)
y [Configuración de avisos](deploy/dual/INTEGRACIONES.md).
