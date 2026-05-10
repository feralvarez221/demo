# Cómo crear y ejecutar el portal en su PC

Esta guía explica los pasos para usar el portal municipal en una computadora personal o en una computadora de la municipalidad.

## 1. Instalar Node.js

1. Abra <https://nodejs.org/>.
2. Descargue la versión **LTS**.
3. Instálela dejando las opciones predeterminadas.
4. Reinicie la terminal o la computadora si Windows no reconoce el comando `node`.

Para comprobar la instalación, abra una terminal y ejecute:

```bash
node --version
```

Debe aparecer una versión 18 o superior.

## 2. ¿Dónde está la carpeta del proyecto?

En este entorno de trabajo la carpeta del proyecto está en:

```text
/workspace/demo
```

Esa es la carpeta completa que debe copiar a su PC. Dentro debe ver archivos como `server.js`, `package.json`, `README.md`, `iniciar-windows.bat` e `INSTALACION-PC.md`.

### ¿De dónde descargo esa carpeta?

Depende de cómo esté abriendo este proyecto:

1. **Si su plataforma muestra un panel de archivos**, busque la carpeta `/workspace/demo` y use la opción **Download**, **Descargar** o **Download as ZIP**. Esa descarga es la que debe llevar a su PC.
2. **Si tiene acceso a una terminal de este entorno**, puede crear un archivo comprimido con este comando:

   ```bash
   cd /workspace && tar -czf portal-municipal.tar.gz demo
   ```

   Luego descargue el archivo `portal-municipal.tar.gz`, descomprímalo en su PC y renombre la carpeta si desea, por ejemplo a `PortalMunicipal`.
3. **Si el proyecto está en GitHub o en un repositorio**, abra el repositorio y use **Code > Download ZIP**. Después descomprima el ZIP en su PC.

### Si no aparece ningún panel de archivos

En algunas plataformas no existe un botón visible para descargar archivos. En ese caso tiene estas alternativas:

1. **Crear un ZIP desde la terminal de este entorno** si la plataforma permite ejecutar comandos:

   ```bash
   cd /workspace && zip -r portal-municipal.zip demo -x 'demo/.git/*' 'demo/data/*.json' 'demo/public/uploads/*.pdf' 'demo/public/uploads/*/*.pdf'
   ```

   Si `zip` no está instalado, use:

   ```bash
   cd /workspace && tar -czf portal-municipal.tar.gz demo
   ```

2. **Subirlo a un repositorio Git**, por ejemplo GitHub, GitLab o Bitbucket. Después, en su PC, puede descargarlo con **Code > Download ZIP** o con `git clone`.
3. **Pedir a quien administra la plataforma** que le entregue el contenido de `/workspace/demo` como archivo `.zip`. En entornos tipo API o chat, a veces no hay descarga directa desde la conversación.

Si no tiene panel de archivos, terminal, Git ni forma de recibir un ZIP, entonces no hay un canal técnico para descargar automáticamente esta carpeta desde aquí; habría que recrear el proyecto en su PC copiando los archivos manualmente o publicarlo primero en un repositorio.

Lo importante es que al descomprimir o copiar, la carpeta final contenga `server.js`, `package.json`, `public`, `data` e `iniciar-windows.bat`.

## 3. Copiar el proyecto a su PC

Copie toda la carpeta del proyecto a su computadora y póngale un nombre fácil de reconocer. Por ejemplo, en Windows:

```text
C:\PortalMunicipal
```

En Linux o macOS puede usar una carpeta como:

```text
/home/usuario/PortalMunicipal
```

No copie solo archivos sueltos: copie la carpeta completa para conservar `data`, `public`, `tests` y los scripts de inicio.

## 4. ¿Se puede trabajar en Visual Studio Code?

Sí. Lo recomendable es trabajar el proyecto con **Visual Studio Code**.

1. Instale Visual Studio Code desde <https://code.visualstudio.com/>.
2. Abra Visual Studio Code.
3. Seleccione **File > Open Folder** o **Archivo > Abrir carpeta**.
4. Elija la carpeta donde copió el proyecto, por ejemplo `C:\PortalMunicipal`.
5. Abra la terminal integrada con **Terminal > New Terminal**.
6. Ejecute:

```bash
npm start
```

Después abra el navegador en `http://localhost:3000`.

También puede editar desde Visual Studio Code estos archivos principales:

- `server.js`: lógica del portal, rutas, administrador, solicitudes y subida de PDFs.
- `public/styles.css`: colores, diseño y estilos visuales.
- `.env`: usuario, contraseña, puerto y correo del administrador.
- `README.md` e `INSTALACION-PC.md`: documentación.

## 5. Iniciar en Windows

1. Entre a la carpeta del proyecto.
2. Haga doble clic en `iniciar-windows.bat`.
3. Se creará automáticamente el archivo `.env` si todavía no existe.
4. Abra el navegador en:

```text
http://localhost:3000
```

## 6. Iniciar en Linux o macOS

Abra una terminal dentro de la carpeta del proyecto y ejecute:

```bash
./iniciar-linux-mac.sh
```

Después abra:

```text
http://localhost:3000
```

## 7. Entrar como administrador

La primera vez puede ingresar en:

```text
http://localhost:3000/admin/login
```

Credenciales iniciales:

```text
Usuario: admin
Contraseña: admin123
```

Después cambie la contraseña en el archivo `.env`:

```env
ADMIN_USER=admin
ADMIN_PASSWORD=escriba-una-clave-segura
```

Detenga el servidor y vuelva a iniciarlo para aplicar el cambio.

## 8. Subir documentos PDF

1. Ingrese al panel de administrador.
2. Complete el título del documento.
3. Seleccione una carpeta existente o escriba una carpeta nueva.
4. Seleccione el archivo PDF.
5. Presione **Publicar documento**.

La ciudadanía podrá ver y descargar el documento desde:

```text
http://localhost:3000/documentos
```

## 9. Recibir solicitudes de información

Las personas pueden enviar solicitudes desde:

```text
http://localhost:3000/solicitar
```

Todas las solicitudes quedan guardadas y visibles en el panel de administrador.

Opcionalmente, si el equipo tiene configurado `sendmail` o Postfix, puede editar `.env` para enviar también un correo al administrador:

```env
ADMIN_EMAIL=transparencia@municipalidad.gob
SENDMAIL_PATH=/usr/sbin/sendmail
```

En Windows normalmente se recomienda revisar las solicitudes desde el panel, o más adelante conectar un servicio SMTP formal.

## 10. Dónde se guarda la información

- Documentos PDF: `public/uploads/`
- Registro de documentos: `data/documents.json`
- Solicitudes ciudadanas: `data/requests.json`
- Configuración: `.env`

Haga copias de seguridad periódicas de las carpetas `data` y `public/uploads`.

## 11. Detener el portal

En la ventana donde está corriendo el servidor presione:

```text
Ctrl + C
```

Si Windows pregunta si desea terminar el proceso, responda `S` y presione Enter.
