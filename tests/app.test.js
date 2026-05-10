const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs/promises');
const { once } = require('events');
const { server, ensureStorage, paths, slugify, sessions } = require('../server');

let baseUrl;

async function resetStorage() {
  await fs.rm(paths.DOCUMENTS_FILE, { force: true });
  await fs.rm(paths.REQUESTS_FILE, { force: true });
  await fs.rm(paths.UPLOAD_DIR, { recursive: true, force: true });
  sessions.clear();
  await ensureStorage();
}

async function startServer() {
  if (!server.listening) {
    server.listen(0);
    await once(server, 'listening');
  }
  baseUrl = `http://127.0.0.1:${server.address().port}`;
}

async function stopServer() {
  if (server.listening) {
    server.close();
    await once(server, 'close');
  }
}

function cookieFrom(response) {
  return response.headers.get('set-cookie')?.split(';')[0] || '';
}

function multipart(fields, file) {
  const boundary = `----test-${Date.now()}`;
  const chunks = [];
  for (const [name, value] of Object.entries(fields)) {
    chunks.push(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`);
  }
  chunks.push(`--${boundary}\r\nContent-Disposition: form-data; name="pdf"; filename="${file.filename}"\r\nContent-Type: application/pdf\r\n\r\n`);
  chunks.push(file.content);
  chunks.push(`\r\n--${boundary}--\r\n`);
  return { body: Buffer.concat(chunks.map((chunk) => Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))), contentType: `multipart/form-data; boundary=${boundary}` };
}

beforeEach(async () => { await resetStorage(); await startServer(); });
afterEach(async () => { await resetStorage(); await stopServer(); });

test('muestra la página pública y registra solicitudes de información', async () => {
  const home = await fetch(`${baseUrl}/`);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /Portal de Transparencia Municipal/);

  const response = await fetch(`${baseUrl}/solicitar`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ name: 'Ana Pérez', email: 'ana@example.com', details: 'Solicito el presupuesto vigente.', responseMethod: 'Correo electrónico' }),
    redirect: 'manual',
  });
  assert.equal(response.status, 302);

  const saved = JSON.parse(await fs.readFile(paths.REQUESTS_FILE, 'utf8'));
  assert.equal(saved.length, 1);
  assert.equal(saved[0].name, 'Ana Pérez');
});

test('permite al administrador subir y descargar PDFs organizados en carpetas', async () => {
  const loginPage = await fetch(`${baseUrl}/admin/login`);
  const cookie = cookieFrom(loginPage);
  const login = await fetch(`${baseUrl}/admin/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie },
    body: new URLSearchParams({ username: 'admin', password: 'admin123' }),
    redirect: 'manual',
  });
  assert.equal(login.status, 302);

  const payload = multipart({ title: 'Presupuesto anual', newFolder: 'Presupuesto 2026', description: 'Documento de presupuesto municipal' }, { filename: 'presupuesto.pdf', content: Buffer.from('%PDF-1.4\n% demo\n') });
  const upload = await fetch(`${baseUrl}/admin/documentos`, {
    method: 'POST',
    headers: { 'content-type': payload.contentType, cookie },
    body: payload.body,
    redirect: 'manual',
  });
  assert.equal(upload.status, 302);

  const docs = JSON.parse(await fs.readFile(paths.DOCUMENTS_FILE, 'utf8'));
  assert.equal(docs.length, 1);
  assert.equal(docs[0].folderSlug, slugify('Presupuesto 2026'));

  const list = await fetch(`${baseUrl}/documentos`);
  assert.match(await list.text(), /Presupuesto anual/);

  const download = await fetch(`${baseUrl}/documentos/${docs[0].id}/descargar`);
  assert.equal(download.headers.get('content-type'), 'application/pdf');
});
