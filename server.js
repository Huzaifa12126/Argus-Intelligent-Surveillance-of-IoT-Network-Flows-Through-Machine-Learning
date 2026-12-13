// Zero-dependency offline server. Optional --dev enables the React/Vite editor workflow.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { spawn } = require('node:child_process');
const root = __dirname;
const frontendRoot = path.join(root, 'MBGWO-IDS-Intrusion-Detection-for-IoT-Networks-main', 'frontend');
const dist = path.join(frontendRoot, 'dist');
const dataRoot = path.join(root, 'data');
const port = Number(process.env.PORT || 3000);
const apiPort = Number(process.env.ARGUS_API_PORT || 8000);
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.csv': 'text/csv; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
function serve(req, res, base, name, spa = false) {
  let filename = path.resolve(base, '.' + name);
  if (filename !== base && !filename.startsWith(base + path.sep)) { res.writeHead(403).end('Forbidden'); return; }
  if (!fs.existsSync(filename) || !fs.statSync(filename).isFile()) {
    if (!spa || path.extname(name)) { res.writeHead(404).end('File not found'); return; }
    filename = path.join(base, 'index.html');
  }
  if (!fs.existsSync(filename)) { res.writeHead(503).end('Build the frontend first: npm run build'); return; }
  res.setHeader('Content-Type', mime[path.extname(filename)] || 'application/octet-stream');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Content-Length', fs.statSync(filename).size);
  if (req.method === 'HEAD') res.end();
  else fs.createReadStream(filename).on('error', () => res.destroy()).pipe(res);
}
async function start() {
  let pythonChild;
  if (!process.env.ARGUS_NO_API && fs.existsSync(path.join(root, 'backend/models/model-metadata.json'))) {
    let running = false;
    try { const health = await fetch(`http://127.0.0.1:${apiPort}/health`, { signal: AbortSignal.timeout(800) }).then(r => r.json()); running = health.service === 'argus'; } catch {}
    if (!running) {
      const python = process.env.ARGUS_PYTHON || path.join(root, 'backend', '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
      if (fs.existsSync(python)) {
        pythonChild = spawn(python, ['-m', 'uvicorn', 'backend.app:app', '--host', '127.0.0.1', '--port', String(apiPort)], { cwd: root, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
        pythonChild.stderr.on('data', data => process.stderr.write(`[Python API] ${data}`));
        pythonChild.on('error', e => console.error(`Python API: ${e.message}. Recorded SHAP examples still work offline.`));
      } else console.log('Python environment not found. Recorded SHAP examples work; install backend/requirements.txt for uploaded predictions.');
    }
  }
  function proxy(req, res) {
    if (!['GET', 'POST', 'HEAD'].includes(req.method)) { res.writeHead(405).end('Method not allowed'); return; }
    if (Number(req.headers['content-length'] || 0) > 2 * 1024 * 1024) { res.writeHead(413).end('Request is too large'); req.resume(); return; }
    const upstream = http.request({ hostname: '127.0.0.1', port: apiPort, path: req.url.slice(4), method: req.method, headers: { ...req.headers, host: `127.0.0.1:${apiPort}` } }, response => { res.writeHead(response.statusCode, response.headers); response.pipe(res); });
    upstream.setTimeout(120_000, () => upstream.destroy(Error('Explanation timed out')));
    upstream.on('error', () => { if (!res.headersSent) res.writeHead(503, { 'Content-Type': 'application/json' }).end(JSON.stringify({ detail: 'Local Python API unavailable. Use Viva examples for recorded SHAP explanations, or install backend/requirements.txt and restart node server.js.' })); else res.destroy(); });
    let bytes = 0;
    req.on('data', chunk => { bytes += chunk.length; if (bytes > 2 * 1024 * 1024) { req.unpipe(upstream); if (!res.headersSent) res.writeHead(413).end('Request is too large'); upstream.destroy(); } });
    req.pipe(upstream);
  }
  let vite;
  if (process.argv.includes('--dev')) {
    const entry = path.join(frontendRoot, 'node_modules/vite/dist/node/index.js');
    if (!fs.existsSync(entry)) throw Error('Install frontend dependencies first: npm run setup');
    const { createServer } = await import(pathToFileURL(entry).href);
    vite = await createServer({ root: frontendRoot, configFile: path.join(frontendRoot, 'vite.config.js'), server: { middlewareMode: true, hmr: { port: port + 1, host: '127.0.0.1' } }, appType: 'spa' });
  }
  const server = http.createServer((req, res) => {
    let name;
    try { name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch { res.writeHead(400).end('Invalid URL'); return; }
    if (name.startsWith('/api/')) { proxy(req, res); return; }
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405, { Allow: 'GET, HEAD' }).end('Method not allowed'); return; }
    if (name.startsWith('/data/')) { serve(req, res, dataRoot, name.slice(5)); return; }
    if (vite) vite.middlewares(req, res);
    else serve(req, res, dist, name, true);
  });
  server.on('error', error => { console.error(error.code === 'EADDRINUSE' ? `Port ${port} is already in use. Open http://localhost:${port}, or set PORT to another number.` : error.message); process.exitCode = 1; close(); });
  server.listen(port, '127.0.0.1', () => console.log(`\nArgus is ready: http://localhost:${port}\nMode: ${vite ? 'React development (hot reload)' : 'offline viva demo'}\nDataset: http://localhost:${port}/data/NF-ToN-IoT-v2.csv\nPress Ctrl+C to stop.\n`));
  async function close() {
    if (server.listening) server.close(); if (vite) await vite.close();
    if (pythonChild?.pid) {
      if (process.platform === 'win32') spawn('taskkill', ['/pid', String(pythonChild.pid), '/t', '/f'], { windowsHide: true, stdio: 'ignore' });
      else pythonChild.kill();
    }
  }
  process.on('SIGINT', close);
  process.on('SIGTERM', close);
}
start().catch(error => { console.error(error.message); process.exitCode = 1; });
