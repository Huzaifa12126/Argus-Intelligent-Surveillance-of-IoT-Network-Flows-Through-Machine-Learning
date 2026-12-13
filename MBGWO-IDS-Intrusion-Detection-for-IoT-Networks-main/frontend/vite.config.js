import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const localSample = { name: 'argus-local-sample', configureServer(server) {
  server.middlewares.use('/data', (req, res, next) => {
    const name = req.url.split('?')[0].slice(1);
    if (!['sample-metadata.json', 'NF-ToN-IoT-v2.csv', 'train.csv', 'test.csv', 'split-indices.json'].includes(name)) return next();
    const file = fileURLToPath(new URL(`../../data/${name}`, import.meta.url));
    if (!fs.existsSync(file)) return next();
    res.setHeader('Content-Type', name.endsWith('.json') ? 'application/json' : 'text/csv');
    fs.createReadStream(file).pipe(res);
  });
} };
export default defineConfig({ plugins: [react(), tailwindcss(), localSample], build: { rollupOptions: { output: { manualChunks: { charts: ['recharts'], icons: ['lucide-react'] } } } }, server: { proxy: { '/api': { target: 'http://127.0.0.1:8000', rewrite: p => p.replace(/^\/api/, '') } } } });
