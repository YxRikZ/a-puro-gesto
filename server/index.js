import express from 'express';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Server as SocketIOServer } from 'socket.io';
import { GameManager, getCategoriesMetadata } from './gameManager.js';
import { registerSocketHandlers } from './socketHandlers.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '0.0.0.0';
const DIST_DIR = path.resolve(__dirname, '../dist');
const IS_PRODUCTION = fs.existsSync(path.join(DIST_DIR, 'index.html')) && process.env.NODE_ENV !== 'development';

function getLocalNetworkInterfaces() {
  const nets = os.networkInterfaces();
  const candidates = [];

  for (const [name, addrs] of Object.entries(nets)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family === 'IPv4' && !addr.internal) {
        candidates.push({ name, address: addr.address });
      }
    }
  }

  // Prioritize typical Wi-Fi / LAN interfaces over virtual Docker/bridge adapters
  const scoreInterface = ({ name, address }) => {
    let score = 0;
    const lower = name.toLowerCase();
    if (/wi-?fi|wlan|en0|wlp/.test(lower)) score += 50;
    else if (/eth|enp|en1/.test(lower)) score += 30;
    if (/docker|br-|veth|virbr|vbox|vmnet|tailscale|utun/.test(lower)) score -= 60;
    if (address.startsWith('192.168.')) score += 40;
    else if (address.startsWith('10.')) score += 25;
    else if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(address)) score += 10;
    return score;
  };

  candidates.sort((a, b) => scoreInterface(b) - scoreInterface(a));
  return candidates;
}

const app = express();
app.use(express.json());

const httpServer = http.createServer(app);
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: true,
    methods: ['GET', 'POST'],
  },
  pingInterval: 10000,
  pingTimeout: 20000,
});

const gameManager = new GameManager();
registerSocketHandlers(io, gameManager);

// Health & info APIs
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, rooms: gameManager.rooms.size, uptime: process.uptime() });
});

app.get('/api/server-info', (_req, res) => {
  const interfaces = getLocalNetworkInterfaces();
  res.json({
    localIp: interfaces[0]?.address ?? null,
    interfaces,
    port: PORT,
    isProduction: IS_PRODUCTION,
  });
});

app.get('/api/categories', (_req, res) => {
  res.json({ categories: getCategoriesMetadata() });
});

// Serve built React app when dist exists
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
      return next();
    }
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

httpServer.listen(PORT, HOST, () => {
  const interfaces = getLocalNetworkInterfaces();
  const primaryIp = interfaces[0]?.address;

  console.log('\n====================================================');
  console.log('  🎭 ¡A Puro Gesto! — Servidor en tiempo real listo');
  console.log('====================================================');
  console.log(`  Local:        http://localhost:${PORT}`);
  if (primaryIp) {
    console.log(`  Red Wi-Fi:    http://${primaryIp}:${PORT}`);
    console.log(`  Tablet /Host: http://${primaryIp}:${PORT}/host`);
  } else {
    console.log('  Red Wi-Fi:    No se detectó interfaz LAN IPv4');
  }
  console.log('====================================================\n');
});
