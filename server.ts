import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const SEGMENTATION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    subjectType: {
      type: Type.STRING,
      description: "One of 'portrait', 'person', 'product', or 'object'.",
    },
    box: {
      type: Type.OBJECT,
      properties: {
        ymin: { type: Type.INTEGER },
        xmin: { type: Type.INTEGER },
        ymax: { type: Type.INTEGER },
        xmax: { type: Type.INTEGER },
      },
      required: ['ymin', 'xmin', 'ymax', 'xmax'],
    },
    foregroundPolygons: {
      type: Type.ARRAY,
      description:
        'List of closed polygons tracing the exact outer silhouette of the foreground subject(s). Coordinates are normalized integers 0..1000 (x=0 left to 1000 right, y=0 top to 1000 bottom). Include 28 to 50 boundary points per main subject.',
      items: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            x: { type: Type.INTEGER },
            y: { type: Type.INTEGER },
          },
          required: ['x', 'y'],
        },
      },
    },
    holePolygons: {
      type: Type.ARRAY,
      description:
        'Optional closed polygons for interior background holes completely enclosed inside the foreground subject (for example, gap between an arm and torso or inside a handle).',
      items: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            x: { type: Type.INTEGER },
            y: { type: Type.INTEGER },
          },
          required: ['x', 'y'],
        },
      },
    },
  },
  required: ['subjectType', 'box', 'foregroundPolygons'],
};

async function callGeminiWithRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = msg.includes('429') || msg.includes('503') || msg.includes('500') || msg.includes('UNAVAILABLE');
      if (!isTransient || attempt === retries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 600 * Math.pow(2, attempt)));
    }
  }
  throw lastErr;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '15mb' }));

  app.post('/api/ai-remove-bg', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured in the server environment. Please check Settings > Secrets.',
        });
        return;
      }

      const { imageBase64, mimeType, mode, targetPoint, targetBox } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        mode?: string;
        targetPoint?: { x: number; y: number };
        targetBox?: { xmin: number; ymin: number; xmax: number; ymax: number };
      };

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'Missing imageBase64 payload.' });
        return;
      }

      const safeMime = mimeType && mimeType.startsWith('image/') ? mimeType : 'image/jpeg';
      const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');

      const targetHint = targetBox
        ? `Specifically select and trace ONLY the main object or person located inside the bounding box [xmin=${Math.round(targetBox.xmin)}, ymin=${Math.round(targetBox.ymin)}, xmax=${Math.round(targetBox.xmax)}, ymax=${Math.round(targetBox.ymax)}] (0..1000 scale).`
        : targetPoint
        ? `Specifically select and trace ONLY the distinct object or person located at coordinate (x=${Math.round(targetPoint.x)}, y=${Math.round(targetPoint.y)}) on the 0..1000 scale.`
        : '';

      const modeHint =
        mode === 'portrait'
          ? 'Focus carefully on the person/portrait (hair outline, ears, face, neck, shoulders, torso, and clothing).'
          : mode === 'studio'
          ? 'Separate the studio foreground subject cleanly from any studio backdrop, shadows, or floor reflections.'
          : 'Identify the main foreground subject(s) — whether a person, portrait, product, or object — and trace their exact silhouette.';

      const prompt = [
        'You are a precision studio image segmentation engine for professional background removal and subject selection.',
        targetHint || modeHint,
        'Return accurate normalized polygon coordinates (integers 0..1000, where x=0 is left, x=1000 is right, y=0 is top, y=1000 is bottom) tightly tracing the outer silhouette of the selected subject(s).',
        'Include 28 to 50 ordered vertices per subject polygon following hair, ears, shoulders, arms, hands, clothing edges, or product contours closely without cutting into the subject.',
        'If there are clear enclosed background gaps (like between an arm and torso), add them to holePolygons.',
      ].join(' ');

      const response = await callGeminiWithRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: safeMime,
                  data: cleanBase64,
                },
              },
              { text: prompt },
            ],
          },
          config: {
            systemInstruction:
              'Output valid JSON strictly matching the schema. Always trace the full foreground subject tightly with normalized 0..1000 coordinates.',
            responseMimeType: 'application/json',
            responseSchema: SEGMENTATION_SCHEMA,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        })
      );

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Empty response returned from Gemini AI.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      if (!Array.isArray(parsed.foregroundPolygons) || parsed.foregroundPolygons.length === 0) {
        res.status(422).json({ error: 'AI could not detect a distinct foreground subject in this photo.' });
        return;
      }

      res.json(parsed);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'AI background segmentation failed.';
      const status =
        msg.includes('PERMISSION_DENIED') || msg.includes('403')
          ? 403
          : msg.includes('API_KEY_INVALID') || msg.includes('400')
          ? 400
          : msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')
          ? 429
          : 500;
      res.status(status).json({ error: msg });
    }
  });

  const distDir = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProd) {
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api/')) {
        res.sendFile(path.join(distDir, 'index.html'));
        return;
      }
      next();
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`ChobiStudio server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
