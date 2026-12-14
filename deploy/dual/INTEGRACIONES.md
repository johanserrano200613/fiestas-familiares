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
