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
