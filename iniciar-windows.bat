@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo No se encontro Node.js en esta PC.
  echo Instale Node.js LTS desde https://nodejs.org/ y vuelva a ejecutar este archivo.
  pause
  exit /b 1
)

if not exist .env (
  copy .env.example .env >nul
  echo Se creo el archivo .env con valores iniciales.
  echo IMPORTANTE: edite .env para cambiar ADMIN_PASSWORD antes de usar en produccion.
)

echo.
echo Iniciando Portal Municipal de Transparencia...
echo Abra su navegador en: http://localhost:3000
echo Para detenerlo, cierre esta ventana o presione Ctrl+C.
echo.
npm start
pause
