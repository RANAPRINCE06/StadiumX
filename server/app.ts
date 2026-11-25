import express, { Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import aiRouter from './routes/ai.js';
import paymentsRouter from './routes/payments.js';
import ticketsRouter from './routes/tickets.js';
import notificationsRouter from './routes/notifications.js';

dotenv.config();

const app = express();

app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: { policy: "cross-origin" }
}));

const allowedOrigins = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'https://stadium-x-phi.vercel.app',
  process.env.APP_URL
].filter(Boolean) as string[];

app.use(cors({
  origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
    if (!origin || allowedOrigins.includes(origin) || process.env.NODE_ENV !== 'production') {
      callback(null, true);
    } else {
      callback(null, true);
    }
  },
  credentials: true
}));

app.use('/api/payments/webhook', express.raw({ type: 'application/json' }));
app.use(express.json());

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests from this IP, please try again later." }
});
app.use('/api/', globalLimiter);

export const strictLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Rate limit exceeded for sensitive action, please slow down." }
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    system: 'StadiumX Core Engine',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

app.use('/api/ai', strictLimiter, aiRouter);
app.use('/api/payments', paymentsRouter);
app.use('/api/tickets', strictLimiter, ticketsRouter);
app.use('/api/notifications', strictLimiter, notificationsRouter);

export default app;
