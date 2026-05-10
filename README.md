# Portal Municipal de Transparencia

Aplicación web funcional para una municipalidad que necesita publicar información pública en PDF, organizarla por carpetas y recibir solicitudes ciudadanas de información.

## Funciones principales

- Página pública con resumen de documentos, carpetas y solicitudes recibidas.
- Biblioteca pública de PDFs con búsqueda, organización por carpetas y descarga directa.
- Formulario ciudadano para solicitudes de información pública.
- Panel de administrador protegido por usuario y contraseña.
- Carga de archivos PDF con carpeta existente o carpeta nueva.
- Registro local de documentos y solicitudes en archivos JSON.
- Notificación opcional por correo usando `sendmail` si el servidor lo tiene configurado.

## Requisitos

- Node.js 18 o superior.
- No requiere base de datos ni paquetes externos para iniciar.

## Guía rápida para usarlo en su PC

La carpeta del proyecto en este entorno es `/workspace/demo`; esa carpeta completa se descarga o se copia a la PC. Si su plataforma tiene panel de archivos, descargue `/workspace/demo` como ZIP; si no aparece ningún panel pero tiene terminal, cree un paquete con `cd /workspace && zip -r portal-municipal.zip demo -x 'demo/.git/*'` o con `cd /workspace && tar -czf portal-municipal.tar.gz demo`. Si tampoco tiene terminal ni panel, necesitará subir el proyecto a GitHub/GitLab o pedir que le entreguen `/workspace/demo` como ZIP. Si quiere ejecutarlo en Windows, use `iniciar-windows.bat`. En Linux o macOS, use `./iniciar-linux-mac.sh`. También puede abrir la carpeta en Visual Studio Code con **File > Open Folder**. La guía completa está en `INSTALACION-PC.md`.

## Configuración

1. Copie el archivo de ejemplo de variables de entorno:

   ```bash
   cp .env.example .env
   ```

2. Edite `.env` y cambie las credenciales iniciales:

   ```env
   ADMIN_USER=admin
   ADMIN_PASSWORD=una-clave-segura
   ADMIN_EMAIL=transparencia@municipalidad.gob
   ```

3. Opcionalmente configure `SENDMAIL_PATH` para que cada solicitud se envíe al correo del administrador. Si no se configura, las solicitudes se guardan igualmente en el panel administrativo.

## Uso

```bash
npm start
```

Abra `http://localhost:3000`.

## Rutas importantes

- `/` - página principal del portal.
- `/documentos` - información pública disponible para descarga.
- `/solicitar` - formulario de solicitud ciudadana.
- `/admin/login` - ingreso administrativo.
- `/admin` - panel para subir PDFs, crear carpetas y revisar solicitudes.

## Almacenamiento

- Los metadatos se guardan en `data/documents.json` y `data/requests.json`.
- Los PDF se guardan en `public/uploads/<carpeta>/`.
- Estos archivos de datos se ignoran en Git para evitar publicar información sensible o documentos reales.

## Pruebas

```bash
npm test
```
