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

## Asistente para la coordinadora

Con el servicio actualizado y conectado, abrir una sola vez Mi negocio → Conexiones → Asistente. Enviar el código generado desde el celular de coordinación al WhatsApp secundario en menos de diez minutos. Son dos números distintos. No registrar a la coordinadora como trabajadora. Solo funciona en chats individuales con celulares colombianos. Revocar el asistente al cambiar o perder el celular. Proteger el equipo, la clave del puente y el acceso web, porque dan acceso a información del negocio y operaciones de coordinación.

- En el catálogo configurar para cada servicio los responsables habituales, la cantidad de personas y el equipo exclusivo. Guardar permisos de WhatsApp en Equipo. Con el asistente vinculado, aceptar desde el enlace inicia automáticamente el reparto con protección de día completo. Si faltan asignaciones, hay cruces o líneas libres, revisar manualmente la reserva. La aceptación comercial se conserva.
- Escribir HOY, MAÑANA, AGENDA, COBRAR, PAGAR o COTIZACIONES. El resumen se intenta una vez al día entre las 8 y las 20 de Colombia cuando esté conectado. No se repiten envíos inciertos.
- Ejemplos de registro en mensajes separados. Reemplazar el número de ejemplo por el correcto y esperar la solicitud de confirmación.

    Cliente confirmó #12

    Me pagaron 200 mil #12 transferencia

    Confirmar fecha #12

    Le pagué a Ana 80 mil #12 efectivo de 120 mil

- Confirmar con SÍ y los cuatro dígitos recibidos, o responder NO. El código caduca en cinco minutos. Se registra el pago en pesos, sin mover dinero. El primer pago individual exige el total acordado. Se admiten efectivo, transferencia y otro. Para corregir movimientos usar la web.
- El trabajador contesta ACEPTO o RECHAZO seguido del código de tarea. BAJA desactiva los avisos. Cada empleado autorizado necesita su propio número. Los mensajes de más de cinco minutos no se procesan. Si se pierde la conexión, verificar el estado antes de repetir.
- Si estaba instalada la versión anterior, desde la carpeta serranos ejecutar git pull --ff-only y luego systemctl --user restart serranos.service. No es necesario volver a crear una clave del computador que siga vigente.
