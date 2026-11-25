const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

export async function fetchAIResponse(prompt: string, context?: string): Promise<string> {
  try {
    const res = await fetch(`${API_BASE_URL}/ai/query`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, context }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'AI service error');
    }
    const data = await res.json();
    return data.response;
  } catch (error: any) {
    console.error('API Error [fetchAIResponse]:', error);
    return `[StadiumX AI] System running in offline fallback mode. Operating parameters normal. (${error.message})`;
  }
}

export async function createPaymentIntent(payload: {
  amount: number;
  currency?: string;
  bookingId: string;
  userId: string;
}) {
  const res = await fetch(`${API_BASE_URL}/payments/create-intent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || 'Payment initialization failed');
  }
  return res.json();
}

export async function generateTicketQR(ticket: {
  ticketId: string;
  bookingId: string;
  userId: string;
  eventId: string;
  seatNumber: string;
  tier?: string;
}) {
  const res = await fetch(`${API_BASE_URL}/tickets/generate-qr`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(ticket),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || 'Failed to generate ticket QR');
  }
  return res.json();
}

export async function validateGateTicket(payload: {
  ticketId: string;
  signature: string;
}) {
  const res = await fetch(`${API_BASE_URL}/tickets/validate-gate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || 'Gate validation error');
  }
  return res.json();
}

export async function sendNotificationConfirmation(payload: {
  recipientEmail: string;
  recipientName?: string;
  type: 'booking_confirmation' | 'canteen_ready' | 'gate_entry_alert';
  details: Record<string, any>;
}) {
  try {
    const res = await fetch(`${API_BASE_URL}/notifications/send-confirmation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch (error) {
    console.warn('Failed to send notification via server proxy:', error);
    return { success: false };
  }
}
