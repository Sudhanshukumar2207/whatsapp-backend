import dotenv from 'dotenv';
dotenv.config({ override: true });

import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { Server as SocketIOServer } from 'socket.io';
import { connectDatabase } from './config/db.js';
import { setIO } from './config/socket.js';
import { seedAdmin } from './services/auth.service.js';
import authRoutes from './routes/auth.routes.js';
import conversationRoutes from './routes/conversation.routes.js';
import messageRoutes from './routes/message.routes.js';
import templateRoutes from './routes/template.routes.js';
import webhookRoutes from './routes/webhook.routes.js';
import { notFound, errorHandler } from './middleware/error.js';

if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is required');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const storageDirectory = path.resolve(__dirname, '../storage');
const allowedOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);

const app = express();
const server = http.createServer(app);
const io = new SocketIOServer(server, {
  cors: {
    origin: allowedOrigins.length ? allowedOrigins : true,
    credentials: true,
  },
  transports: ['polling', 'websocket'],
});
setIO(io);

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: allowedOrigins.length ? allowedOrigins : true, credentials: true }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(
  express.json({
    limit: '2mb',
    verify: (req, res, buffer) => {
      req.rawBody = buffer;
    },
  })
);
app.use('/media-files', express.static(storageDirectory, { maxAge: '1d' }));
app.use('/api', rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: true, legacyHeaders: false }));

app.get('/', (req, res) => res.json({ ok: true, service: 'whatsapp-dashboard-api' }));
app.get('/health', (req, res) => res.json({ ok: true, service: 'whatsapp-dashboard-api' }));
app.get('/api/health', (req, res) => res.json({ ok: true, service: 'whatsapp-dashboard-api' }));
app.use('/webhooks', webhookRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/templates', templateRoutes);
app.use(notFound);
app.use(errorHandler);

io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token;

    if (!token) {
      return next(new Error("Authentication required"));
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    socket.user = {
      id: decoded.id || decoded.userId,
      email: decoded.email,
      role: decoded.role,
    };

    next();
  } catch (error) {
    console.log("Socket auth failed:", error.message);
    next(new Error("Invalid token"));
  }
});

io.on('connection', (socket) => {
  socket.join('authenticated-users');
  socket.emit('socket:ready', { connected: true });
});

await connectDatabase();
await seedAdmin();

const port = Number(process.env.PORT || 5000);
server.listen(port, '0.0.0.0', () => {
  console.log(`API listening on http://0.0.0.0:${port}`);
});
