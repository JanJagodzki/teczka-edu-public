const fs = require('node:fs');
const path = require('node:path');

const publicDir = path.join(__dirname, 'public');
const clientDir = path.join(__dirname, 'client');

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf'
};

// Skrypty tablicy korzystają ze wspólnych zmiennych. Kolejność określa numer pliku.
function buildClient() {
  let code = "(() => {\n'use strict';\n";
  const files = fs.readdirSync(clientDir).sort();
  for (const file of files) {
    if (file.endsWith('.js')) {
      code += fs.readFileSync(path.join(clientDir, file), 'utf8') + '\n;\n';
    }
  }
  return code + '})();';
}

const client = buildClient();

function serveFile(route, res) {
  if (route === '/js/app.js') {
    res.writeHead(200, { 'Content-Type': types['.js'], 'Cache-Control': 'no-store' });
    return res.end(client);
  }

  const file = route === '/' ? 'index.html' : route.slice(1);
  const type = types[path.extname(file)];
  const fullPath = path.join(publicDir, file);
  if (!type || !/^[a-zA-Z0-9_/-]+\.[a-z]+$/.test(file) || !fs.existsSync(fullPath)) {
    res.writeHead(404);
    return res.end('Nie znaleziono pliku');
  }

  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
  fs.createReadStream(fullPath).pipe(res);
}

module.exports = serveFile;
