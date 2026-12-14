# Dos negocios en una VM

Una instalación nueva usa dos nombres DNS, una versión de la app y dos procesos Node 24. Cada proceso tiene su usuario Linux, puerto de loopback y directorio privado. El modo se fija en el servidor. No hay selector de negocio en el navegador.

| Instalación | Modo | Puerto | Usuario inicial |
|---|---|---|---|
| hermana | individual | 3000 | ADMIN |
| tia | equipo | 3001 | ADMIN, después TIA y RESPONSABLE |

## Antes de publicar

1. Para Oracle, comprueba que la consola identifique como **Always Free** la VM A1, las cuotas disponibles en la región principal y el almacenamiento, incluido el disco de arranque. No actualices a pago ni aceptes recursos con costo estimado. Verifica capacidad y condiciones [en Oracle](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm). El paquete x64 de Actions no sirve en ARM. Este flujo compila en la VM.
2. Prepara Ubuntu 24.04, Node 24 instalado para todos en el PATH del sistema, npm, git, age, curl, Caddy y actualizaciones de seguridad. Permite TCP 80/443 y limita 22 a la IP del administrador, solo llaves. Nunca abras 3000 ni 3001. Asigna dos registros A al IPv4 de la VM. Usa nombres que controles.
3. Monta un volumen persistente en /var/lib/fiestas por UUID en fstab. Verifica con `mountpoint /var/lib/fiestas`. El directorio raíz debe permitir atravesarlo a ambos usuarios, y cada subdirectorio tendrá permisos 0700. Este flujo crea bases vacías. Para migrar datos reales, detén antes la instalación anterior, respalda y restaura la base, los PDF e imágenes solo en el negocio dueño, con su propietario Linux. Nunca mezcles copias ni ejecutes db:demo en la VM.
4. Genera la clave con `age-keygen -o privada.age` en un equipo externo. Guarda dos copias protegidas. Lleva únicamente la clave pública a la VM. Sustituye los ejemplos de abajo.

Desde un clon limpio en la VM, revisa el commit elegido y ejecuta como usuario de despliegue con sudo.

```bash
sudo install -d -m 755 -o "$USER" /opt/cotizador
sudo bash deploy/dual/configurar.sh hermana.example.org tia.example.org age1CLAVE_PUBLICA
bash deploy/dual/publicar.sh
sudo systemctl status negocio@hermana negocio@tia
```

Conserva las variables en /etc/cotizador/ y agrega FIESTAS_MARGEN si el negocio define su objetivo. El script de configuración no sobrescribe las variables existentes. Crea cada cuenta una vez, cambiando negocio, nombre y rol. No escribas el PIN en la línea de comandos.

```bash
cd /opt/cotizador/actual
negocio=hermana
read -rsp 'PIN temporal: ' USUARIO_PIN
export USUARIO_PIN
sudo --preserve-env=USUARIO_PIN -u "fiestas-$negocio" node --env-file="/etc/cotizador/$negocio.env" --import tsx scripts/usuario.ts ADMIN Propietaria
unset USUARIO_PIN
```

Si sudo restringe conservar variables, abre una sesión de administración y crea la cuenta como el usuario de servicio sin dejar el PIN en archivos. En el Caddyfile agrega una sola vez `import /etc/cotizador/*.caddy` fuera de los bloques. Ejecuta `sudo caddy validate --config /etc/caddy/Caddyfile && sudo systemctl reload caddy`. Comprueba ambos /login por HTTPS, cambia los PIN temporales y valida que el catálogo de una no aparezca en la otra.

## Actualizar y recuperar

Ejecuta `git pull --ff-only` en el clon, revisa los cambios y ejecuta `bash deploy/dual/publicar.sh`. Compila y prueba antes de detener servicios. Comprueba la copia de cada instalación antes de migrar. Si falla una copia o migración, los procesos quedan detenidos por seguridad. Revisa el error antes de arrancar. Conserva la ruta de `readlink /opt/cotizador/actual` antes de actualizar. Para revertir con esquema compatible, detén ambos servicios, devuelve el enlace actual a la ruta anterior y arranca ambos. Si el esquema es incompatible, restaura primero cada conjunto de datos en un directorio nuevo y valida su integridad.

Los temporizadores copia@hermana.timer y copia@tia.timer crean archivos cifrados a las 03:15 de Colombia en cada carpeta copias. Retienen 30 días. Ejecuta `sudo systemctl start copia@hermana copia@tia` y revisa `sudo journalctl -u copia@hermana -u copia@tia -n 30`. Vigila espacio y fallos. **La copia local no cubre la pérdida del disco.** Usa el [respaldo remoto cifrado a OCI y la prueba de restauración](RESPALDOS-OCI.md) para este modo dual. Hasta habilitarlo, copia los archivos cifrados fuera de la VM; el flujo GCS del README principal corresponde a una sola instalación.

Prueba cada copia al instalar y cada mes fuera del servidor con el repositorio, Node 24 y la clave privada.

```bash
set -eo pipefail
destino=$(mktemp -d)
age -d -i privada.age copia.tar.gz.age | tar -xz -C "$destino" --no-same-owner
node scripts/archivos-respaldo.mjs "$destino"
```

El directorio temporal contiene datos personales sin cifrar. Elimínalo después de verificar la prueba.

### Si la VM fuera Google Compute Engine e2-micro

- **Conservar:** los dos usuarios y procesos, Caddy, SQLite separado, volumen persistente, PDF y los temporizadores. Enlaza el disco al mismo punto de montaje, actualiza DNS/firewall y conserva o reconfigura Calendar y Meta. Las integraciones no dependen de que la VM sea Oracle.
- **Cambiar:** la máquina es x86-64. Compila y prueba el release en otro Linux x64 compatible antes de trasladarlo, con los binarios nativos de Prisma, SQLite y Sharp preparados para el sistema de destino. El `publicar.sh` actual compila en la VM y no es el método que recomendamos en 1 GiB.
- **Deja de funcionar tal como está:** el modo OCI `instance_principal` no existe en GCE; sin cambio de credenciales no hay subida a OCI ni publicación de métricas. Si se mantiene OCI, usa `api_key` con identidades OCI de alcance mínimo separadas, y archivos legibles solo por su respectivo servicio. Las alarmas se quedan en OCI. Cambiar el bucket a GCS no es intercambiable: exigiría adaptar transporte, restauración y alerta de ausencia; no se cambió en esta rama.
- **Riesgo de operación:** e2-micro ofrece 1 GiB y 0,25 vCPU sostenida compartida. Dos Next.js, Caddy y los picos de PDF/Sharp, avisos, OCI CLI y compresión pueden provocar lentitud, reinicios por memoria o avisos retrasados. Probar primero con datos ficticios, fuera de producción, sin solapar respaldos innecesariamente. Revisar memoria disponible, swap, OOM y tiempos con ambos negocios activos y dos PDF simultáneos, y con el temporizador de avisos corriendo. Considerar aceptable solo con margen de memoria de al menos 25 % al pico y sin OOM ni incumplir ventanas de avisos. No medido: no dar por aprobada para dos negocios.
- **Costos:** el nivel gratis cubre e2-micro en regiones elegibles, disco estándar y tráfico hasta su cuota. No presupuestar IPv4 pública como gratis; la tarifa publicada para una IPv4 externa en uso en VM estándar es US$0,005/h (unos US$3,65 por 730 h), sin incluir otros consumos ni impuestos. Ver [máquinas E2](https://docs.cloud.google.com/compute/docs/general-purpose-machines#e2_machine_types), [nivel gratis](https://docs.cloud.google.com/free/docs/free-cloud-features#compute) y [precios de IP](https://cloud.google.com/vpc/network-pricing#ipaddress).
