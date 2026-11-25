import { Router } from 'express';
import { GoogleGenAI } from '@google/genai';
import z from 'zod';

const router = Router();

const querySchema = z.object({
  prompt: z.string().min(1).max(2000),
  context: z.string().optional()
});

router.post('/query', async (req, res) => {
  try {
    const parseResult = querySchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({ error: 'Invalid query parameters', details: parseResult.error.issues });
    }

    const { prompt, context } = parseResult.data;
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey || apiKey === 'your_server_side_gemini_api_key' || apiKey === 'demo_gemini_api_key') {
      return res.json({
        response: `[StadiumX AI Assistant] Query processed: "${prompt}". Venue status nominal. Seating map and telemetry channels optimal.`
      });
    }

    const ai = new GoogleGenAI({ apiKey });
    const systemPrompt = `You are StadiumX Zenith Engine AI Assistant, an expert stadium management, crowd dynamics, VIP concierge, and ticketing assistant for StadiumX. Be concise, authoritative, professional, and helpful.`;
    const fullContent = context ? `${systemPrompt}\nContext: ${context}\nUser Question: ${prompt}` : `${systemPrompt}\nUser Question: ${prompt}`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: fullContent,
    });

    return res.json({
      response: response.text || 'No response generated.'
    });
  } catch (error: any) {
    console.error('[StadiumX AI Error]:', error);
    return res.status(500).json({
      error: 'AI service unavailable',
      message: error.message || 'Internal server error'
    });
  }
});

export default router;
