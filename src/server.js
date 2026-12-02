// Placeholder tahap 0 — server HTTP minimal tanpa dependensi.
// Tujuan: `npm start` tidak menunjuk berkas yang tidak ada.
// Server Express, routing per role, dan middleware dikerjakan pada tahap 1 dan setelahnya.

import { createServer } from 'node:http';

const port = Number(process.env.PORT) || 3000;

const server = createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', tahap: 0 }));
    return;
  }
  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('ReVolt — server placeholder tahap 0. Endpoint aplikasi belum tersedia.\n');
});

server.listen(port, () => {
  console.log(`[revolt] placeholder server berjalan di http://localhost:${port}`);
});
