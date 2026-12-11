# Serrano’s · Fase 1

Aplicación para cotizar decoración, sonido, luces, flores, fotografía y alquiler. El catálogo, las cotizaciones y sus versiones se guardan en SQLite con Prisma.

## Qué se construyó

1. **Acceso.** La tía entra a Nueva cotización. El admin también puede editar el catálogo. El responsable entra a Mis tareas. Las cuentas reales cambian su PIN temporal en el primer ingreso. El administrador puede restablecerlo desde Usuarios. El PIN se guarda como un hash con sal.
2. **Catálogo.** Cada servicio tiene unidad, qué incluye, responsable y precios editables. Activar o desactivar un servicio controla su disponibilidad para cotizar.
3. **Cotización.** El editor muestra el total mientras cambias cantidades, precios o descuento. Para un servicio del catálogo sin base, pide el precio base para esa cotización y el precio cobrado. En una línea libre solo pide el cobrado. El indicador `fuera_de_rango` queda guardado aunque decidas continuar.
4. **PDF y versiones.** El servidor genera el PDF de la versión emitida. Las revisiones se hacen en un borrador nuevo. La primera aceptación se registra en un toque. Reemplazarla requiere confirmación explícita. El historial guarda la versión, el usuario y la hora de Colombia. El anticipo del PDF es el solicitado. Los abonos y la confirmación de la fecha corresponden a fases posteriores.

## Probar en tu computador

Necesitas Node.js 24, npm y una terminal Bash. Ejecuta esto una vez dentro de la carpeta del proyecto.

```bash
mkdir -p data
touch data/fiestas.sqlite
chmod 600 data/fiestas.sqlite
printf 'DATABASE_URL="file:%s/data/fiestas.sqlite"\n' "$PWD" > .env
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

## Despliegue previsto

El destino principal es una **VM Ubuntu Oracle Cloud Always Free**, de tipo Ampere A1, con **un proceso Next.js** y Caddy para HTTPS. Monta un **volumen de bloques separado** en `/var/lib/fiestas`. SQLite vive en `/var/lib/fiestas/fiestas.sqlite`, fuera del código. Así se conserva al reiniciar o actualizar la app y se puede remontar en otra VM. Oracle sujeta la VM gratuita a disponibilidad regional y puede reclamar instancias inactivas. [Recursos Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)

1. Aprovisiona la VM y el volumen en la región principal dentro de las cuotas Always Free. Monta el volumen por UUID en `/etc/fstab`. Configura un nombre DNS que apunte a la VM, habilita HTTPS y deja el puerto de Next.js solo en loopback.
2. Instala Node.js 24 y Caddy. En Ubuntu instala también `build-essential` y `python3` por si el adaptador SQLite necesita compilarse. Crea un usuario de sistema `fiestas`, con permisos de lectura y escritura sobre el volumen ya montado. Copia el proyecto en `/opt/fiestas/app` con permisos de acceso para ese usuario.
3. En la carpeta de la app crea `.env` con `DATABASE_URL="file:/var/lib/fiestas/fiestas.sqlite"`. Como el usuario de servicio crea el archivo vacío con permisos `0600` si es una instalación nueva, instala dependencias con `npm ci`, ejecuta `npm run db:migrate` y compila con `npm run build`.
4. Crea cuentas reales de cada rol. En Bash puedes leer el PIN de forma silenciosa. Repite el comando cambiando el rol y el nombre según corresponda.

   ```bash
   read -rs -p 'PIN temporal: ' PIN_NUEVO
   USUARIO_PIN="$PIN_NUEVO" npm run db:usuario -- ADMIN Johan
   unset PIN_NUEVO
   ```

5. Instala `deploy/fiestas.service` en `/etc/systemd/system/`. Adapta el dominio de `deploy/Caddyfile` en `/etc/caddy/Caddyfile`. Ejecuta `sudo systemctl daemon-reload`, `sudo systemctl enable --now fiestas.service` y valida y recarga Caddy. Comprueba el login HTTPS antes de cargar datos reales. La unidad activa `FIESTAS_PROXY_CONFIABLE=1` y Caddy sobrescribe `X-Fiestas-IP` con la IP de la conexión. Usa esta opción solo con Next.js accesible exclusivamente desde el proxy de confianza. Si ejecutas la app sin ese proxy, deja la opción desactivada.

Si no hay capacidad en Oracle Cloud, una alternativa es **Render Free para Next.js y Neon Free para Postgres**. Render Free usa almacenamiento efímero. Migrar a Neon requeriría un cambio de proveedor, adaptador y migraciones Prisma, exportar los datos de SQLite y volver a probar los flujos. Neon Free ofrece una ventana de restauración de seis horas. El plan alternativo incluiría un `pg_dump` diario desde un ejecutor externo con copias privadas. [Render Free](https://render.com/docs/free) · [Neon Free](https://neon.com/docs/faqs/free-plan-limits-and-quotas)

### Respaldos automáticos de SQLite

- Crea un **bucket privado dedicado** en OCI Object Storage e instala OCI CLI en el PATH del servicio. Autoriza la VM mediante un grupo dinámico de OCI y limita el permiso del grupo a crear objetos bajo `sqlite/` en ese bucket. Autoriza al servicio Object Storage de la región a aplicar la regla de ciclo de vida en el compartimento. Conserva permisos de lectura y descarga para tu cuenta administradora. [Políticas de OCI](https://docs.oracle.com/en-us/iaas/Content/Identity/policiescommon/commonpolicies.htm) · [Ciclo de vida](https://docs.oracle.com/en-us/iaas/Content/Object/Tasks/usinglifecyclepolicies.htm)
- Crea `/etc/fiestas-respaldo.env` con `OCI_NAMESPACE=...` y `OCI_BACKUP_BUCKET=...`. Aplica `deploy/retencion-oci.json` como política de ciclo de vida del bucket dedicado para eliminar copias después de 30 días.
- Copia `deploy/fiestas-respaldo.service` y `deploy/fiestas-respaldo.timer` a `/etc/systemd/system/`. Ejecuta `sudo systemctl daemon-reload`, `sudo systemctl start fiestas-respaldo.service` y confirma en el bucket que se creó el primer archivo. Después activa `sudo systemctl enable --now fiestas-respaldo.timer`. Se ejecutará cada día a las **3:15 a. m. de Colombia**. Consulta el resultado con `sudo journalctl -u fiestas-respaldo.service`.
- Cada ejecución copia SQLite mediante su API de respaldo, comprueba la integridad y sube el archivo a un lugar separado de la VM. Para ensayar la restauración descarga una copia, ábrela en una carpeta de prueba y verifica cotizaciones y versiones. En un incidente, detén la app, conserva la base anterior y sus archivos auxiliares, instala la copia verificada como `fiestas.sqlite` con propietario `fiestas` y modo `0600`, aplica las migraciones pendientes y vuelve a iniciar el servicio.

La copia y la restauración se pueden probar localmente con `node scripts/respaldo.mjs data/fiestas.sqlite /ruta/copia-nueva.sqlite`. La VM, el dominio y el bucket quedan pendientes de aprovisionamiento.
