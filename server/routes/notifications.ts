import { Router } from 'express';
import z from 'zod';

const router = Router();

const notificationSchema = z.object({
  recipientEmail: z.string().email(),
  recipientName: z.string().optional(),
  type: z.enum(['booking_confirmation', 'canteen_ready', 'gate_entry_alert']),
  details: z.record(z.any(), z.any())
});

router.post('/send-confirmation', async (req, res) => {
  try {
    const parseResult = notificationSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({ error: 'Invalid notification request', details: parseResult.error.issues });
    }

    const { recipientEmail, recipientName, type, details } = parseResult.data;

    console.log(`[StadiumX Notification Dispatch] Type: ${type} -> To: ${recipientEmail} (${recipientName || 'Customer'})`);
    console.log(`Payload details:`, JSON.stringify(details, null, 2));

    return res.json({
      success: true,
      message: `Notification dispatch triggered for ${recipientEmail}`,
      dispatchedAt: new Date().toISOString()
    });
  } catch (error: any) {
    console.error('[Notification Dispatch Error]:', error);
    return res.status(500).json({ error: 'Failed to send notification' });
  }
});

export default router;
