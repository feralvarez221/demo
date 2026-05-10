const http = require('http');
const fs = require('fs/promises');
const fss = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const querystring = require('querystring');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const PUBLIC_DIR = path.join(ROOT, 'public');
const UPLOAD_DIR = path.join(PUBLIC_DIR, 'uploads');
const DOCUMENTS_FILE = path.join(DATA_DIR, 'documents.json');
const REQUESTS_FILE = path.join(DATA_DIR, 'requests.json');
const sessions = new Map();


function loadEnvFile(file = path.join(ROOT, '.env')) {
  if (!fss.existsSync(file)) return;
  const lines = fss.readFileSync(file, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const [key, ...valueParts] = trimmed.split('=');
    const value = valueParts.join('=').trim().replace(/^['"]|['"]$/g, '');
    if (!process.env[key.trim()]) process.env[key.trim()] = value;
  }
}

loadEnvFile();

const DEFAULT_FOLDERS = [
  'Estructura orgánica y funciones',
  'Presupuesto y ejecución',
  'Compras y contrataciones',
  'Nómina y recursos humanos',
  'Actas, acuerdos y resoluciones',
  'Informes y auditorías',
  'Servicios municipales',
  'Otra información pública',
];

function slugify(value) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'documentos';
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[char]));
}

function safeJoin(base, target) {
  const resolved = path.resolve(base, target);
  if (!resolved.startsWith(path.resolve(base))) throw new Error('Ruta no permitida');
  return resolved;
}

async function ensureStorage() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  await Promise.all(DEFAULT_FOLDERS.map((folder) => fs.mkdir(path.join(UPLOAD_DIR, slugify(folder)), { recursive: true })));
  await ensureJsonFile(DOCUMENTS_FILE, []);
  await ensureJsonFile(REQUESTS_FILE, []);
}

async function ensureJsonFile(file, fallback) {
  try { await fs.access(file); } catch { await fs.writeFile(file, JSON.stringify(fallback, null, 2)); }
}

async function readJson(file, fallback = []) {
  try { return JSON.parse(await fs.readFile(file, 'utf8') || '[]'); } catch { return fallback; }
}

async function writeJson(file, data) {
  await fs.writeFile(file, JSON.stringify(data, null, 2));
}

function getConfiguredFolders(documents = []) {
  const names = new Set(DEFAULT_FOLDERS);
  for (const doc of documents) names.add(doc.folderName);
  return [...names].sort((a, b) => a.localeCompare(b, 'es'));
}

function parseCookies(header = '') {
  return Object.fromEntries(header.split(';').filter(Boolean).map((part) => {
    const [key, ...value] = part.trim().split('=');
    return [key, decodeURIComponent(value.join('='))];
  }));
}

function getSession(req, res) {
  const cookies = parseCookies(req.headers.cookie);
  let id = cookies.sid;
  if (!id || !sessions.has(id)) {
    id = crypto.randomUUID();
    sessions.set(id, {});
    res.setHeader('Set-Cookie', `sid=${encodeURIComponent(id)}; HttpOnly; SameSite=Lax; Path=/`);
  }
  return sessions.get(id);
}

function redirect(res, location) {
  res.writeHead(302, { Location: location });
  res.end();
}

function sendHtml(res, title, content, options = {}) {
  const adminLink = options.admin ? '<a href="/admin">Panel</a><a href="/admin/logout">Salir</a>' : '<a href="/admin/login">Administrador</a>';
  res.writeHead(options.status || 200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)} | Portal Municipal</title><link rel="stylesheet" href="/styles.css"></head>
<body><header class="site-header"><nav class="nav container"><a class="brand" href="/">Municipalidad Transparente</a><div><a href="/documentos">Información pública</a><a href="/solicitar">Solicitar información</a>${adminLink}</div></nav><section class="hero container"><p class="eyebrow">Ley de libre acceso a la información pública</p><h1>${escapeHtml(title)}</h1><p>Portal funcional para publicar documentos oficiales, descargarlos y recibir solicitudes ciudadanas.</p></section></header><main class="container">${content}</main><footer class="footer container">Portal demostrativo adaptable a los requisitos legales locales. Última actualización: ${new Date().toLocaleDateString('es')}</footer></body></html>`);
}

function flash(session) {
  const message = session.message;
  delete session.message;
  return message ? `<div class="alert ${message.type}">${escapeHtml(message.text)}</div>` : '';
}

async function readBody(req, limit = 30 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error('La solicitud supera el tamaño permitido.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function parseForm(req) {
  const body = await readBody(req, 1024 * 1024);
  return querystring.parse(body.toString('utf8'));
}

function parseMultipart(buffer, boundary) {
  const parts = [];
  const marker = Buffer.from(`--${boundary}`);
  let start = buffer.indexOf(marker) + marker.length + 2;
  while (start > marker.length) {
    const next = buffer.indexOf(marker, start);
    if (next === -1) break;
    const part = buffer.subarray(start, next - 2);
    const headerEnd = part.indexOf('\r\n\r\n');
    if (headerEnd !== -1) {
      const headers = part.subarray(0, headerEnd).toString('utf8');
      const content = part.subarray(headerEnd + 4);
      const name = /name="([^"]+)"/.exec(headers)?.[1];
      const filename = /filename="([^"]*)"/.exec(headers)?.[1];
      const contentType = /Content-Type: ([^\r\n]+)/i.exec(headers)?.[1] || '';
      if (name) parts.push({ name, filename, contentType, content });
    }
    start = next + marker.length + 2;
  }
  const fields = {};
  const files = {};
  for (const part of parts) {
    if (part.filename) files[part.name] = part;
    else fields[part.name] = part.content.toString('utf8');
  }
  return { fields, files };
}

function isAdmin(session) { return session.isAdmin === true; }
function validateAdmin(username, password) { return username === (process.env.ADMIN_USER || 'admin') && password === (process.env.ADMIN_PASSWORD || 'admin123'); }

async function publicHome(res) {
  const documents = await readJson(DOCUMENTS_FILE);
  const requests = await readJson(REQUESTS_FILE);
  const latest = documents.slice(-5).reverse().map((doc) => `<li><a href="/documentos/${doc.id}/descargar">${escapeHtml(doc.title)}</a><span>${escapeHtml(doc.folderName)}</span></li>`).join('') || '<li>Aún no hay documentos publicados.</li>';
  sendHtml(res, 'Portal de Transparencia Municipal', `<section class="grid stats"><article><strong>${documents.length}</strong><span>Documentos publicados</span></article><article><strong>${getConfiguredFolders(documents).length}</strong><span>Carpetas de información</span></article><article><strong>${requests.length}</strong><span>Solicitudes recibidas</span></article></section><section class="card"><h2>Documentos recientes</h2><ul class="doc-list compact">${latest}</ul><a class="button" href="/documentos">Ver toda la información pública</a></section><section class="card split"><div><h2>Solicitudes de información</h2><p>La ciudadanía puede presentar solicitudes por medio de un formulario. Si se configura SENDMAIL_PATH, el administrador recibirá una notificación automática por correo.</p></div><a class="button secondary" href="/solicitar">Crear solicitud</a></section>`);
}

async function publicDocuments(req, res, url) {
  const documents = await readJson(DOCUMENTS_FILE);
  const q = (url.searchParams.get('q') || '').trim().toLowerCase();
  const filtered = q ? documents.filter((doc) => [doc.title, doc.description, doc.folderName].join(' ').toLowerCase().includes(q)) : documents;
  const groups = filtered.reduce((all, doc) => { all[doc.folderName] ||= []; all[doc.folderName].push(doc); return all; }, {});
  const folders = Object.keys(groups).sort((a, b) => a.localeCompare(b, 'es'));
  sendHtml(res, 'Información pública', `<section class="card"><form class="search" method="get"><input name="q" placeholder="Buscar por título, carpeta o descripción" value="${escapeHtml(url.searchParams.get('q') || '')}"><button>Buscar</button></form></section>${folders.length ? folders.map((folder) => `<section class="card folder"><h2>📁 ${escapeHtml(folder)}</h2><ul class="doc-list">${groups[folder].map((doc) => `<li><div><a href="/documentos/${doc.id}/descargar">${escapeHtml(doc.title)}</a><p>${escapeHtml(doc.description || 'Sin descripción')}</p><small>Publicado: ${escapeHtml(new Date(doc.createdAt).toLocaleDateString('es'))}</small></div><a class="button small" href="/documentos/${doc.id}/descargar">Descargar PDF</a></li>`).join('')}</ul></section>`).join('') : '<section class="card"><p>No se encontraron documentos.</p></section>'}`);
}

async function downloadDocument(req, res, id) {
  const documents = await readJson(DOCUMENTS_FILE);
  const doc = documents.find((item) => item.id === id);
  if (!doc) return sendHtml(res, 'Documento no encontrado', '<section class="card"><p>El documento solicitado no existe.</p></section>', { status: 404 });
  const filePath = safeJoin(UPLOAD_DIR, doc.relativePath);
  res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${encodeURIComponent(doc.originalName)}"` });
  fss.createReadStream(filePath).pipe(res);
}

function requestForm(res, session) {
  sendHtml(res, 'Solicitar información pública', `${flash(session)}<section class="card"><form method="post" action="/solicitar" class="form"><label>Nombre completo<input name="name" required maxlength="120"></label><label>Correo electrónico<input type="email" name="email" required maxlength="180"></label><label>Teléfono (opcional)<input name="phone" maxlength="40"></label><label>Información solicitada<textarea name="details" required rows="7" maxlength="3000" placeholder="Describa con claridad la información que necesita"></textarea></label><label>Forma preferida de respuesta<select name="responseMethod"><option>Correo electrónico</option><option>Consulta presencial</option><option>Entrega digital</option></select></label><button class="button" type="submit">Enviar solicitud</button></form></section>`);
}

async function saveRequest(req, res, session) {
  const form = await parseForm(req);
  if (!form.name || !form.email || !form.details) { session.message = { type: 'error', text: 'Complete nombre, correo e información solicitada.' }; return redirect(res, '/solicitar'); }
  const infoRequest = { id: crypto.randomUUID(), name: String(form.name), email: String(form.email), phone: String(form.phone || ''), details: String(form.details), responseMethod: String(form.responseMethod || 'Correo electrónico'), status: 'Nueva', createdAt: new Date().toISOString() };
  const requests = await readJson(REQUESTS_FILE);
  requests.push(infoRequest);
  await writeJson(REQUESTS_FILE, requests);
  await notifyAdmin(infoRequest);
  session.message = { type: 'success', text: 'Solicitud enviada correctamente. El administrador recibirá la información.' };
  redirect(res, '/solicitar');
}

async function adminPanel(res, session) {
  const documents = await readJson(DOCUMENTS_FILE);
  const requests = await readJson(REQUESTS_FILE);
  const folders = getConfiguredFolders(documents);
  sendHtml(res, 'Panel de administración', `${flash(session)}<section class="grid two"><article class="card"><h2>Subir PDF</h2><form method="post" action="/admin/documentos" enctype="multipart/form-data" class="form"><label>Título<input name="title" required maxlength="180"></label><label>Carpeta existente<select name="folderName">${folders.map((folder) => `<option>${escapeHtml(folder)}</option>`).join('')}</select></label><label>Nueva carpeta (opcional)<input name="newFolder" maxlength="120" placeholder="Ej. Viáticos"></label><label>Descripción<textarea name="description" rows="4" maxlength="1000"></textarea></label><label>Archivo PDF<input name="pdf" required type="file" accept="application/pdf,.pdf"></label><button class="button">Publicar documento</button></form></article><article class="card"><h2>Solicitudes recibidas</h2>${requests.length ? `<ul class="request-list">${requests.slice().reverse().map((item) => `<li><strong>${escapeHtml(item.name)}</strong><span>${escapeHtml(item.email)} · ${escapeHtml(new Date(item.createdAt).toLocaleString('es'))}</span><p>${escapeHtml(item.details)}</p></li>`).join('')}</ul>` : '<p>No hay solicitudes registradas.</p>'}</article></section><section class="card"><h2>Documentos publicados</h2>${documents.length ? `<ul class="doc-list">${documents.slice().reverse().map((doc) => `<li><div><strong>${escapeHtml(doc.title)}</strong><p>${escapeHtml(doc.folderName)}</p></div><form method="post" action="/admin/documentos/${doc.id}/eliminar" onsubmit="return confirm('¿Eliminar documento?')"><button class="link-danger">Eliminar</button></form></li>`).join('')}</ul>` : '<p>No hay documentos publicados.</p>'}</section>`, { admin: true });
}

async function uploadDocument(req, res, session) {
  const boundary = /boundary=(.+)$/.exec(req.headers['content-type'] || '')?.[1];
  if (!boundary) throw new Error('Formulario inválido.');
  const { fields, files } = parseMultipart(await readBody(req), boundary);
  const pdf = files.pdf;
  if (!pdf || !pdf.content.length || (!pdf.contentType.includes('pdf') && !pdf.filename.toLowerCase().endsWith('.pdf'))) {
    session.message = { type: 'error', text: 'Debe seleccionar un archivo PDF válido.' };
    return redirect(res, '/admin');
  }
  const folderName = (fields.newFolder || fields.folderName || 'Otra información pública').trim();
  const folderSlug = slugify(folderName);
  await fs.mkdir(path.join(UPLOAD_DIR, folderSlug), { recursive: true });
  const id = crypto.randomUUID();
  const filename = `${Date.now()}-${id}.pdf`;
  await fs.writeFile(path.join(UPLOAD_DIR, folderSlug, filename), pdf.content);
  const documents = await readJson(DOCUMENTS_FILE);
  documents.push({ id, title: fields.title || pdf.filename, description: fields.description || '', folderName, folderSlug, originalName: pdf.filename, relativePath: path.join(folderSlug, filename), size: pdf.content.length, createdAt: new Date().toISOString() });
  await writeJson(DOCUMENTS_FILE, documents);
  session.message = { type: 'success', text: 'Documento publicado correctamente.' };
  redirect(res, '/admin');
}

async function deleteDocument(res, session, id) {
  const documents = await readJson(DOCUMENTS_FILE);
  const doc = documents.find((item) => item.id === id);
  if (doc) {
    await fs.rm(safeJoin(UPLOAD_DIR, doc.relativePath), { force: true });
    await writeJson(DOCUMENTS_FILE, documents.filter((item) => item.id !== id));
  }
  session.message = { type: 'success', text: 'Documento eliminado.' };
  redirect(res, '/admin');
}

async function notifyAdmin(request) {
  if (!process.env.SENDMAIL_PATH || !process.env.ADMIN_EMAIL) return false;
  const message = [`To: ${process.env.ADMIN_EMAIL}`, `Reply-To: ${request.email}`, `Subject: Nueva solicitud de información pública - ${request.name}`, '', `Nombre: ${request.name}`, `Correo: ${request.email}`, `Teléfono: ${request.phone}`, `Respuesta: ${request.responseMethod}`, '', request.details].join('\n');
  return new Promise((resolve) => {
    const proc = spawn(process.env.SENDMAIL_PATH, ['-t']);
    proc.stdin.end(message);
    proc.on('close', (code) => resolve(code === 0));
    proc.on('error', () => resolve(false));
  });
}

async function serveStatic(req, res, url) {
  if (!url.pathname.startsWith('/styles.css')) return false;
  const file = safeJoin(PUBLIC_DIR, url.pathname.slice(1));
  res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' });
  fss.createReadStream(file).pipe(res);
  return true;
}

async function handle(req, res) {
  const session = getSession(req, res);
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (await serveStatic(req, res, url)) return;
    if (req.method === 'GET' && url.pathname === '/') return publicHome(res);
    if (req.method === 'GET' && url.pathname === '/documentos') return publicDocuments(req, res, url);
    const download = /^\/documentos\/([^/]+)\/descargar$/.exec(url.pathname);
    if (req.method === 'GET' && download) return downloadDocument(req, res, download[1]);
    if (req.method === 'GET' && url.pathname === '/solicitar') return requestForm(res, session);
    if (req.method === 'POST' && url.pathname === '/solicitar') return saveRequest(req, res, session);
    if (req.method === 'GET' && url.pathname === '/admin/login') return sendHtml(res, 'Ingreso de administrador', `${flash(session)}<section class="card narrow"><form method="post" action="/admin/login" class="form"><label>Usuario<input name="username" required autocomplete="username"></label><label>Contraseña<input name="password" required type="password" autocomplete="current-password"></label><button class="button">Entrar</button><p class="hint">Usuario inicial: admin / contraseña inicial: admin123. Cambie estos valores en .env.</p></form></section>`);
    if (req.method === 'POST' && url.pathname === '/admin/login') { const form = await parseForm(req); if (!validateAdmin(form.username, form.password)) { session.message = { type: 'error', text: 'Credenciales inválidas.' }; return redirect(res, '/admin/login'); } session.isAdmin = true; return redirect(res, '/admin'); }
    if (req.method === 'GET' && url.pathname === '/admin/logout') { session.isAdmin = false; return redirect(res, '/'); }
    if (url.pathname.startsWith('/admin') && !isAdmin(session)) return redirect(res, '/admin/login');
    if (req.method === 'GET' && url.pathname === '/admin') return adminPanel(res, session);
    if (req.method === 'POST' && url.pathname === '/admin/documentos') return uploadDocument(req, res, session);
    const del = /^\/admin\/documentos\/([^/]+)\/eliminar$/.exec(url.pathname);
    if (req.method === 'POST' && del) return deleteDocument(res, session, del[1]);
    return sendHtml(res, 'Página no encontrada', '<section class="card"><p>La ruta solicitada no existe.</p></section>', { status: 404 });
  } catch (error) {
    session.message = { type: 'error', text: error.message || 'Ocurrió un error.' };
    return redirect(res, req.headers.referer || '/');
  }
}

const server = http.createServer(handle);
if (require.main === module) ensureStorage().then(() => server.listen(PORT, () => console.log(`Portal disponible en http://localhost:${PORT}`)));
module.exports = { server, ensureStorage, paths: { DOCUMENTS_FILE, REQUESTS_FILE, UPLOAD_DIR }, slugify, sessions };
