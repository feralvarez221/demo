#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "No se encontro Node.js. Instale Node.js LTS desde https://nodejs.org/ y vuelva a ejecutar este archivo."
  exit 1
fi

if [ ! -f .env ]; then
  cp .env.example .env
  echo "Se creo .env con valores iniciales. Cambie ADMIN_PASSWORD antes de usar en produccion."
fi

echo "Iniciando Portal Municipal de Transparencia..."
echo "Abra su navegador en: http://localhost:3000"
echo "Para detenerlo, presione Ctrl+C."
npm start
