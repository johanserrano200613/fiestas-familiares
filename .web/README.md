# Cotizador web publicado

La carpeta .web reúne el frontend y el Worker que sirve los dos negocios. La aplicación Next.js de la raíz tiene otra estructura de datos. No se deben ejecutar migraciones Prisma sobre la base del Worker. Los cambios de GitHub requieren publicación independiente en el sitio existente. Conservar su dominio y su asociación a DB para mantener los QR y enlaces.

## Ensayo

Con Node 24 y las dependencias de la raíz instaladas, ejecutar desde la raíz `bash .web/probar.sh`. Reutiliza lib/finanzas.ts, los logos y las fuentes. La foto encapsulado.jpg se conserva en el alojamiento y debe copiarse a recursos/happy-day si se reconstruye desde cero. Las huellas de ensayo no sirven para producción. Al actualizar el sitio conservar worker/llaves.js, la configuración del proyecto y los recursos propios. Nunca versionar copias, códigos de acceso ni credenciales.

## Recuperación

Descargar por separado desde Mi negocio → Copia de seguridad en cada negocio. Guardar fuera del servidor, con la contraseña en un gestor separado. Hacerlo al cierre de cada jornada y antes de cambiar de proveedor. Los borradores del navegador y las pruebas antiguas fuera de negocios no se incluyen. La descarga es manual.

Para verificar en una máquina privada desde la raíz, usar Bash con Node 24 y un nombre de destino nuevo.

```bash
umask 077
read -rs -p 'Contraseña de la copia ' frase
printf '%s' "$frase" | node .web/scripts/restaurar.mjs copia.fiestas recuperada.sqlite
unset frase
```

El resultado es SQLite sin cifrar. Protegerlo y no subirlo a Git. Se verifican la autenticidad de los registros, los PDF y la integridad SQLite. La restauración local no modifica producción. Para migrar hay que importar los registros en una instancia compatible, conservar los accesos por separado y comprobar enlaces y versiones. Un dominio nuevo no redirige por sí solo los QR anteriores.
