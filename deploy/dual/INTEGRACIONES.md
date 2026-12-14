# Integraciones del modo equipo (Serrano’s)

Aceptar o registrar de manera presencial **no registra un pago**. La última versión emitida y vigente programa Calendar y una orden agrupada por responsable. La cola y la aceptación usan la misma transacción. Solo se lee la cotización pública por GET; se acepta por POST de la misma página. La tía administra cambios y cancelaciones; no se piden respuestas a responsables ni se envía correo.

## Simular primero

En el servidor del negocio, usa su archivo de entorno con base SQLite de prueba, `FIESTAS_MODO=equipo` y `FIESTAS_INTEGRACIONES=simular` (predeterminado). Después de compilar y aplicar migraciones, ejecuta:

```sh
node --env-file=.env --import tsx scripts/procesar-avisos.ts
```

La simulación no abre conexiones externas y marca tareas como simuladas. No cambies tareas simuladas a pendientes para reenviar datos reales. Solo habilita el temporizador de esta instalación después de revisar su EnvironmentFile, usuario y directorio, y comprobar que se encuentran los scripts y dependencias en la entrega. Si instalas con dependencias de producción exclusivamente, incluye el ejecutor tsx y cliente generado en el artefacto, o usa la versión compilada y ajusta ExecStart.

El resumen privado se prepara a las 8 a. m. hora de Colombia y solo cuando
hay pendientes: saldos o pagos con vencimiento hoy, mañana o vencidos,
personal faltante en eventos de hoy o mañana, cruces sin resolver o devoluciones pendientes. Para instalar el temporizador
sin habilitarlo todavía:

```sh
sudo install -m 0644 deploy/dual/avisos@.service deploy/dual/avisos@.timer /etc/systemd/system/
sudo systemctl daemon-reload
```

Después de verificar la instancia de prueba, el administrador puede habilitar
`avisos@tia.timer` en la VM elegida. No habilitarlo para la hermana.

## Activación real posterior a la autorización

- Un calendario privado dedicado a eventos, compartido solo en edición con la cuenta de servicio de Google (no compartir el calendario de uso personal completo). Habilita Calendar API. Configura `FIESTAS_GOOGLE_CALENDAR_ID`, y `FIESTAS_GOOGLE_CREDENCIALES` con la ruta absoluta del JSON, legible solo para proceso autorizado. Define `FIESTAS_INSTANCIA_ID` estable y exclusivo del negocio; no lo cambies después de activar. La app no envía invitaciones y no copia saldos al calendario.
- Número comercial en Cloud API; no hace falta conectar el WhatsApp personal. Ajusta `FIESTAS_META_VERSION`, `FIESTAS_META_PHONE_ID`, `FIESTAS_META_TOKEN`, `FIESTAS_META_IDIOMA`. Configura `FIESTAS_WHATSAPP_RESPONSABLES` como JSON usuario-id → teléfono con indicativo, únicamente con autorización del destinatario. Configura `FIESTAS_WHATSAPP_COORDINADORA` con el número privado autorizado de la tía.
- Plantillas aprobadas por Meta: `FIESTAS_META_PLANTILLA_ORDEN`, cuerpo con 5 campos posicionales (estado/fecha/lugar/encargo/horarios); `FIESTAS_META_PLANTILLA_PRIVADA` con 2 (resumen/enlace privado). Prueba con números de ensayo y plantillas que correspondan a la categoría autorizada. Define `FIESTAS_URL_PUBLICA` como origen HTTPS real del cotizador.
- Solo después de autorización y pruebas, cambia `FIESTAS_INTEGRACIONES=real` en Serrano’s, nunca en Happy Day. No subir claves ni números reales al repositorio.
- El estado «Aceptado por WhatsApp» confirma la recepción por Meta, no la entrega al destinatario. Fallos explícitos recientes permiten reintento manual; cortes durante el envío producen estado incierto sin segundo envío automático. Revisa el estado en la ficha antes de reenviar manualmente. Calendar usa un ID determinista por fiesta y reemplaza sus datos. Si falta el fin del desmontaje, la ficha y Calendar muestran «Franja provisional», y el resumen privado de las 8 a. m. la incluye para las fiestas de hoy o mañana (o ya incluidas por otro pendiente). Se bloquean 360 min desde el inicio del evento, más el traslado de salida; el montaje y el traslado de entrada se suman antes. El administrador del despliegue ajusta el valor para nuevas aceptaciones con `FIESTAS_DURACION_PROVISIONAL_MIN` en `/etc/cotizador/tia.env` (entero de 180 a 1440; inválido o vacío: 360). Reinicia `negocio@tia` para tomar el cambio. El valor se guarda al aceptar y no cambia las nuevas reservas ya aceptadas. Para corregir una fiesta concreta, completa el fin del desmontaje en una revisión y vuelve a aceptarla por el flujo normal.

## Piloto opcional: WhatsApp con Baileys

Baileys es un cliente no oficial de WhatsApp. No cobra por mensaje, pero puede
desvincularse o dejar de funcionar. La tía sigue atendiendo desde su WhatsApp
de siempre; **no vincular ese número**. La app no usa la línea secundaria
para clientes, no atiende respuestas y no importa conversaciones. Mensajes solo
para los responsables autorizados y el resumen privado de la coordinadora;
en el piloto, el resumen apunta a la ficha autenticada sin cifras en el mensaje.
El calendario y la ficha siguen siendo la referencia, incluso si falla un aviso.

1. En una instancia de ensayo del negocio de la tía, con base de datos y
   eventos ficticios, define `FIESTAS_WHATSAPP_TRANSPORTE=baileys`,
   `FIESTAS_BAILEYS_NUMERO` (número secundario con indicativo) y
   `FIESTAS_BAILEYS_SESION=/var/lib/fiestas/tia/whatsapp-piloto/sesion.sqlite`.
   Configura solo los destinos de ensayo con su consentimiento
   (`FIESTAS_WHATSAPP_RESPONSABLES`, `FIESTAS_WHATSAPP_COORDINADORA`).
   La carpeta de sesión debe pertenecer a `fiestas-tia`, con modo 0700.
2. Con el temporizador y el servicio de avisos detenidos, ejecuta desde una
   terminal interactiva privada, bajo `fiestas-tia`, con el entorno del piloto
   cargado y en el directorio del cotizador:
   `node --import tsx scripts/vincular-whatsapp-piloto.ts`.
   Escanea el QR con **Dispositivos vinculados de la línea secundaria**.
   El QR no se comparte, no se registra en el servicio ni sale en la web.
   No copiar la sesión a otra instalación ni incluirla en respaldos del negocio:
   se vuelve a vincular después de recuperar una VM.
3. Prueba primero en `simular`. Para salida real controlada a los destinos del
   piloto, usa `FIESTAS_INTEGRACIONES=real` y, si aún no quieres escribir en
   Calendar, `FIESTAS_CALENDAR_SIMULAR=1`. Usa cotizaciones ficticias **nuevas**
   en cada etapa: las procesadas en simulación no se reenvían.
4. «Enviado por WhatsApp» en este modo significa que Baileys devolvió una
   referencia, no que la persona lo recibió. Si falla antes de enviar, usa
   «Reintentar este aviso» en la orden cuando vuelva la conexión, o coordina
   manualmente desde el WhatsApp habitual (no hagas ambas cosas). Si queda
   incierto, verifica el chat de la línea secundaria antes de cualquier envío
   manual. La aplicación no reintenta un envío incierto ni cambia de transporte
   automáticamente. Registra las respuestas en la ficha como antes.
5. Para apagar el piloto, detén el temporizador y vuelve a `simular`, o configura
   explícitamente el transporte `meta` con sus credenciales y plantillas. Verifica
   las órdenes pendientes antes de reactivar. Quita el dispositivo vinculado
   desde el teléfono secundario si ya no se usará. La línea de la tía no cambia.

[Baileys: dependencia y versión](https://github.com/WhiskeySockets/Baileys/releases/tag/v7.2.2).
