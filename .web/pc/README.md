# Puesta en marcha de Serrano’s

La web funciona sin computador. Para avisos automáticos y una segunda copia diaria se necesita un equipo privado con Internet, Node 24, Git y Linux con systemd de usuario. En Windows se puede usar Ubuntu en WSL con systemd habilitado. Trabaja dentro de la carpeta de usuario de Ubuntu, no en un directorio compartido de Windows. El sistema debe permanecer encendido, con sesión de usuario y sin suspensión. No usa una suscripción de pago.

## Calendario

1. Entrar con el enlace de la tía. En Menú → Mi negocio → Conexiones → Google Calendar crear y copiar el enlace de agenda. Solo se muestra una vez.
2. En el computador abrir [Google Calendar](https://calendar.google.com/calendar/u/0/r/settings/addbyurl) con la cuenta de la tía y pegar solo el enlace que termina en .ics. Nunca pegar allí el acceso administrativo.
3. Comprobar la primera reserva confirmada. Sin horario de trabajo aparecerá todo el día. La sincronización va de la web al calendario, con la frecuencia de actualización que determine el lector. No lee las citas personales ni bloquea días por ellas. Para invalidar un enlace filtrado, revocarlo en Mi negocio.

## Computador

1. En Mi negocio → Conexiones → Computador crear una clave privada. Autoriza consultar datos privados para respaldos y procesar la cola de avisos. No copiarla en GitHub ni en un chat.
2. Desde una terminal de Linux en la cuenta del negocio, con Node 24 y npm instalados, ejecutar

```bash
cd "$HOME"
git clone --branch coordinacion-y-respaldos --single-branch https://github.com/johanserrano200613/fiestas-familiares.git serranos
cd serranos
bash .web/pc/instalar.sh
```

3. Pegar la clave en el asistente, indicar el número secundario colombiano con 57 y diez dígitos, o dejarlo vacío para solo copias. Elegir una contraseña de copia exclusiva de 16 caracteres o más. Conservarla por separado. La configuración local y la sesión quedan en ~/.serranos-pc con permisos privados. Usar cifrado de disco y una cuenta de sistema individual.
4. Si se eligió WhatsApp, desde la línea secundaria abrir Dispositivos vinculados y escanear el QR local. Baileys es un cliente no oficial. Hay riesgo de desconexión o restricciones de la cuenta. No usar la cuenta principal. El código QR y la sesión son secretos.
5. Comprobar el servicio y la copia con

```bash
systemctl --user status serranos.service
journalctl --user -u serranos.service -n 20
ls -lh ~/.serranos-pc/copias
```

El instalador exige que la primera copia se haya generado y restaurado antes de arrancar el servicio. El servicio comprueba cada 15 minutos si falta la copia del día, conserva 30 días y verifica los PDF durante la restauración. No reemplaza los archivos de ese día. Los cambios posteriores entran en la siguiente copia. Mantener otra copia fuera del equipo. Para recuperar una copia consultar la [guía de restauración](../README.md).

## Prueba controlada

- Actualizar en Catálogo los valores, costos, personas por montaje y responsables. Desactivar la casilla Precio de ejemplo únicamente al verificar el precio. Los ejemplos se pueden guardar como borradores.
- En Equipo, entregar una vez el enlace privado de tareas a cada trabajador. Guardar el teléfono y activar el permiso solo con su consentimiento.
- Para la primera prueba usar únicamente un número propio autorizado. Aceptar una cotización real, revisar personal y horario, marcar la opción de WhatsApp y confirmar la cotización. El mensaje identifica fecha y tarea pendiente, sin contacto del cliente ni claves. El trabajador abre su buzón para responder. Solo hay un recordatorio si sigue pendiente cuando faltan menos de dos horas y ya pasó una hora desde el primer aviso.
- Si aparece un estado incierto, revisar el chat antes de enviar manualmente. Un envío no prueba lectura. Al vencer el plazo usar Hoy. El envío de la cotización al cliente sigue siendo manual.
- Para parar el proceso ejecutar `systemctl --user disable --now serranos.service`, revocar la clave de computador en Mi negocio y desvincular la sesión en WhatsApp. No se detiene el cotizador.
