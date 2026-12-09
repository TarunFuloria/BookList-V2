import express from 'express';
import http from 'http';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { connectDB } from './config/db.js';

import authRoutes from './routes/authRoutes.js';
import boardRoutes from './routes/boardRoutes.js';
import noteRoutes from './routes/noteRoutes.js';
import shareRoutes from './routes/shareRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import crmRoutes from './routes/crmRoutes.js';
import audioRoutes from './routes/audioRoutes.js';
import journalRoutes from './routes/journalRoutes.js';
import habitRoutes from './routes/habitRoutes.js';
import chatRoutes from './routes/chatRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import bookmarkRoutes from './routes/bookmarkRoutes.js';
import commentRoutes from './routes/commentRoutes.js';
import { setupMcpHttpRoutes } from './mcp/httpHandler.js';
import { setupOAuthRoutes } from './mcp/oauth.js';
import { startAutoBackupScheduler } from './services/backupService.js';
import { initWebSocketServer } from './services/websocketService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Explicitly scan and load .env from multiple candidate paths to guarantee PM2 has the latest config
const envCandidateFiles = [
  path.resolve(__dirname, '../.env'),
  path.resolve(__dirname, '../../.env'),
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), 'backend/.env'),
  '/var/www/BookList-V2/backend/.env',
  '/var/www/BookList-V2/.env'
];

let envLoadedCount = 0;
for (const envPath of envCandidateFiles) {
  try {
    if (fs.existsSync(envPath)) {
      dotenv.config({ path: envPath, override: true });
      envLoadedCount++;
    }
  } catch {}
}
if (envLoadedCount === 0) {
  dotenv.config();
}

console.log(`[Config] Initialized env variables (scanned ${envCandidateFiles.length} candidate paths).`);
console.log(`[Config] ZeptoMail API status: ${process.env.ZEPTOMAIL_API_KEY ? 'Present (' + process.env.ZEPTOMAIL_API_KEY.slice(0, 15) + '...)' : 'MISSING'}`);

const app = express();
app.set('trust proxy', true);
const PORT = process.env.PORT || 5016;

// Connect to MongoDB
connectDB();

// Start Background Auto-Backup Scheduler (Max 5 Backups)
startAutoBackupScheduler();

// Middleware
app.use(cors({
  origin: true,
  credentials: true
}));

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Health Check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    app: 'MyDeepwork Backend',
    uptime: process.uptime(),
    timestamp: new Date().toISOString()
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/board', boardRoutes);
app.use('/api/notes', noteRoutes);
app.use('/api/shares', shareRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/crm', crmRoutes);
app.use('/api/audio', audioRoutes);
app.use('/api/journal', journalRoutes);
app.use('/api/habits', habitRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/bookmarks', bookmarkRoutes);
app.use('/api/lists', commentRoutes);

// Model Context Protocol (MCP) & OAuth Routes
setupOAuthRoutes(app);
setupMcpHttpRoutes(app);

// APK Download Route
app.get([
  '/downloads/MyDeepWork.apk',
  '/download/MyDeepWork.apk',
  '/downloads/mydeepwork.apk',
  '/download/apk',
  '/downloads/mydeepwork-v1.0.1.apk',
  '/download/mydeepwork-v1.0.1.apk'
], (req, res) => {
  const candidatePaths = [
    path.resolve(__dirname, '../../frontend/public/downloads/MyDeepWork.apk'),
    path.resolve(__dirname, '../../frontend/dist/downloads/MyDeepWork.apk'),
    '/var/www/BookList-V2/frontend/dist/downloads/MyDeepWork.apk',
    '/var/www/BookList-V2/frontend/public/downloads/MyDeepWork.apk',
    path.resolve(__dirname, '../../frontend/public/downloads/mydeepwork-v1.0.1.apk'),
    path.resolve(__dirname, '../../frontend/dist/downloads/mydeepwork-v1.0.1.apk'),
    '/var/www/BookList-V2/frontend/dist/downloads/mydeepwork-v1.0.1.apk',
    path.resolve(__dirname, '../../Native_App/android/app/build/outputs/apk/release/app-release.apk')
  ];
  for (const p of candidatePaths) {
    if (fs.existsSync(p)) {
      return res.download(p, 'MyDeepWork.apk');
    }
  }
  res.status(404).json({
    message: 'MyDeepWork APK is being prepared. Please place MyDeepWork.apk in frontend/public/downloads/'
  });
});

// Root path redirect to wowos.in
app.get('/', (req, res) => {
  res.redirect(301, 'https://wowos.in');
});

// Public view link redirect
app.get('/p/:sid', (req, res) => {
  const clientUrl = process.env.CLIENT_URL || 'https://mydeepwork.in';
  res.redirect(`${clientUrl}/p/${req.params.sid}`);
});

// 404 Handler
app.use((req, res) => {
  res.status(404).json({ message: `Route ${req.originalUrl} not found.` });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('Unhandled Server Error:', err);
  res.status(err.status || 500).json({
    message: err.message || 'Internal Server Error'
  });
});

const server = http.createServer(app);
initWebSocketServer(server);

server.listen(PORT, () => {
  console.log(`[MyDeepwork Server] Running on http://localhost:${PORT}`);
});
