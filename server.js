const http = require('http');
const { WebSocketServer } = require('ws');
const path = require('path');
const fs = require('fs');

const PORT = process.env.PORT || 3000;
const HTML_FILE = path.join(__dirname, 'index.html');

// Log on startup so we can debug in Railway logs
console.log(`__dirname: ${__dirname}`);
console.log(`HTML file path: ${HTML_FILE}`);
console.log(`HTML file exists: ${fs.existsSync(HTML_FILE)}`);

// ── HTTP server ──────────────────────────────────────────────────────────────
const httpServer = http.createServer((req, res) => {
  console.log(`[HTTP] ${req.method} ${req.url}`);

  if (req.url === '/' || req.url === '/index.html') {
    if (!fs.existsSync(HTML_FILE)) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end(`index.html not found at: ${HTML_FILE}`);
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    fs.createReadStream(HTML_FILE).pipe(res);
  } else {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  }
});

// ── WebSocket server ─────────────────────────────────────────────────────────
const wss = new WebSocketServer({ server: httpServer });
const clients = new Set();
let orders = [];

wss.on('connection', (ws) => {
  clients.add(ws);
  console.log(`[WS] Client connected. Total: ${clients.size}`);
  ws.send(JSON.stringify({ type: 'SYNC', orders }));

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    console.log(`[WS] type=${msg.type}`);

    if (msg.type === 'NEW_ORDER') {
      msg.order.id = Date.now();
      orders.unshift(msg.order);
      broadcast({ type: 'NEW_ORDER', order: msg.order }, ws);
    }
    if (msg.type === 'ORDER_STATUS') {
      const order = orders.find(o => o.id === msg.orderId);
      if (order) order.status = msg.status;
      broadcast({ type: 'ORDER_STATUS', orderId: msg.orderId, status: msg.status }, ws);
    }
  });

  ws.on('close', () => { clients.delete(ws); console.log(`[WS] Client left. Total: ${clients.size}`); });
  ws.on('error', () => clients.delete(ws));
});

function broadcast(msg, exclude) {
  const data = JSON.stringify(msg);
  for (const client of clients) {
    if (client !== exclude && client.readyState === 1) client.send(data);
  }
}

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`🔥 Barraquinha server running on 0.0.0.0:${PORT}`);
});
