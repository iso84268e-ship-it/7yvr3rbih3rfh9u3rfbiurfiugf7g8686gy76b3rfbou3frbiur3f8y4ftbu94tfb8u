import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '50mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      alignmentConfigured: Boolean(process.env.ALIGNMENT_SERVICE_URL),
    });
  });

  /**
   * Real forced-alignment bridge.
   * Forwards alignment jobs to an external WhisperX / wav2vec2 / MFA microservice
   * configured via ALIGNMENT_SERVICE_URL (never fabricates proportional timings).
   */
  app.post('/api/alignment/process', async (req, res) => {
    const alignmentUrl = process.env.ALIGNMENT_SERVICE_URL;
    if (!alignmentUrl) {
      return res.status(501).json({
        aligned: false,
        code: 'ALIGNER_NOT_CONFIGURED',
        message:
          'خدمة المحاذاة الآلية (WhisperX / MFA) غير مضبوطة في متغيرات البيئة (ALIGNMENT_SERVICE_URL). يمكنك ضبط التلاوة مباشرة عبر استوديو الوسم الحيّ والموجة الصوتية، أو تشغيل خدمة المحاذاة حسب الدليل في docs/SYNC.md.',
      });
    }

    try {
      const { recitationId, surahNumber, audioUrl, verses } = req.body ?? {};
      if (!recitationId || !surahNumber || !audioUrl || !Array.isArray(verses)) {
        return res.status(400).json({
          aligned: false,
          code: 'INVALID_REQUEST',
          message: 'بيانات طلب المحاذاة غير مكتملة.',
        });
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (process.env.ALIGNMENT_SERVICE_SECRET) {
        headers.Authorization = `Bearer ${process.env.ALIGNMENT_SERVICE_SECRET}`;
      }

      const upstream = await fetch(`${alignmentUrl.replace(/\/$/, '')}/align`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ recitationId, surahNumber, audioUrl, verses }),
      });

      const body = await upstream.json();
      return res.status(upstream.status).json(body);
    } catch (error) {
      console.error('Alignment service error:', error);
      return res.status(502).json({
        aligned: false,
        code: 'ALIGNMENT_UPSTREAM_FAILED',
        message: 'تعذر إتمام المحاذاة عبر الخادم الخارجي. راجع سجل الخدمة.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.ENABLE_HMR === 'true',
        ws: process.env.ENABLE_HMR === 'true' ? {} : false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
