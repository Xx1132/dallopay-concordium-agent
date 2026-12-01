import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
const types = { 'index.html':'text/html', 'style.css':'text/css', 'app.js':'text/javascript', 'InvoiceBook.standard.json':'application/json' };
const port = Number(process.env.PORT || 4173);
createServer(async (req,res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  const file = path === '/' ? 'index.html' : path.slice(1);
  if (!Object.hasOwn(types, file)) { res.writeHead(404).end(); return; }
  try { const content = await readFile('dist/' + file); res.writeHead(200,{'content-type':types[file]}).end(content); }
  catch { res.writeHead(503).end('Run npm run build first.'); }
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:' + port));
