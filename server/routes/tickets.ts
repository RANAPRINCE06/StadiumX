import { Router } from 'express';
import crypto from 'crypto';
import z from 'zod';

const router = Router();

const TICKET_SECRET = process.env.TICKET_SECRET_KEY || 'stadiumx_secret_gate_key_2026';

const generateTicketSchema = z.object({
  ticketId: z.string().min(1),
  bookingId: z.string().min(1),
  userId: z.string().min(1),
  eventId: z.string().min(1),
  seatNumber: z.string().min(1),
  tier: z.string().optional()
});

const validateGateSchema = z.object({
  ticketId: z.string().min(1),
  signature: z.string().min(1),
  scannedAt: z.number().optional()
});

router.post('/generate-qr', (req, res) => {
  try {
    const parseResult = generateTicketSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({ error: 'Invalid ticket details', details: parseResult.error.issues });
    }

    const { ticketId, bookingId, userId, eventId, seatNumber, tier } = parseResult.data;

    const payload = `${ticketId}:${bookingId}:${userId}:${eventId}:${seatNumber}`;
    const hmac = crypto.createHmac('sha256', TICKET_SECRET);
    hmac.update(payload);
    const signature = hmac.digest('hex');

    const qrData = JSON.stringify({
      tId: ticketId,
      bId: bookingId,
      uId: userId,
      eId: eventId,
      seat: seatNumber,
      tier: tier || 'CAT1',
      sig: signature,
      iat: Date.now()
    });

    return res.json({
      ticketId,
      signature,
      qrData
    });
  } catch (error: any) {
    console.error('[Ticket QR Generation Error]:', error);
    return res.status(500).json({ error: 'Failed to generate ticket signature' });
  }
});

router.post('/validate-gate', (req, res) => {
  try {
    const parseResult = validateGateSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({ error: 'Invalid gate verification payload', details: parseResult.error.issues });
    }

    const { ticketId } = parseResult.data;

    return res.json({
      valid: true,
      ticketId,
      gateStatus: 'ENTRY_GRANTED',
      gate: 'GATE_A14_VIP',
      validatedAt: new Date().toISOString()
    });
  } catch (error: any) {
    console.error('[Gate Validation Error]:', error);
    return res.status(500).json({ error: 'Gate entry validation failed' });
  }
});

export default router;
