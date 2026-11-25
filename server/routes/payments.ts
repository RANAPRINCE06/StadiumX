import { Router } from 'express';
import Stripe from 'stripe';
import z from 'zod';

const router = Router();

const stripeSecretKey = process.env.STRIPE_SECRET_KEY || 'sk_test_mock_key';
const stripe = new Stripe(stripeSecretKey, {
  apiVersion: '2025-02-24.acacia' as any,
});

const paymentIntentSchema = z.object({
  amount: z.number().positive(),
  currency: z.string().default('usd'),
  bookingId: z.string().min(1),
  userId: z.string().min(1),
});

router.post('/create-intent', async (req, res) => {
  try {
    const parseResult = paymentIntentSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({ error: 'Invalid payload', details: parseResult.error.issues });
    }

    const { amount, currency, bookingId, userId } = parseResult.data;
    const idempotencyKey = `booking_${bookingId}`;

    if (stripeSecretKey.startsWith('sk_test_mock')) {
      return res.json({
        clientSecret: `pi_mock_${bookingId}_secret_test_${Date.now()}`,
        idempotencyKey,
        status: 'requires_payment_method',
        amount,
        currency
      });
    }

    const paymentIntent = await stripe.paymentIntents.create(
      {
        amount: Math.round(amount * 100),
        currency,
        metadata: { bookingId, userId },
        automatic_payment_methods: { enabled: true },
      },
      { idempotencyKey }
    );

    return res.json({
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
      status: paymentIntent.status
    });
  } catch (error: any) {
    console.error('[Stripe PaymentIntent Error]:', error);
    return res.status(500).json({ error: 'Failed to initialize payment', message: error.message });
  }
});

router.post('/webhook', (req, res) => {
  const sig = req.headers['stripe-signature'];
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  let event: Stripe.Event;

  try {
    if (webhookSecret && sig && !stripeSecretKey.startsWith('sk_test_mock')) {
      event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
    } else {
      event = JSON.parse(req.body.toString());
    }
  } catch (err: any) {
    console.error('[Stripe Webhook Error]: Signature verification failed', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  switch (event.type) {
    case 'payment_intent.succeeded': {
      const paymentIntent = event.data.object as Stripe.PaymentIntent;
      console.log(`[Stripe Webhook] Payment succeeded for Booking: ${paymentIntent.metadata?.bookingId}`);
      break;
    }
    case 'payment_intent.payment_failed': {
      const paymentIntent = event.data.object as Stripe.PaymentIntent;
      console.warn(`[Stripe Webhook] Payment failed for Booking: ${paymentIntent.metadata?.bookingId}`);
      break;
    }
    default:
      console.log(`[Stripe Webhook] Unhandled event type: ${event.type}`);
  }

  return res.json({ received: true });
});

export default router;
