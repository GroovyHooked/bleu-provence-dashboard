import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth } from './_lib/auth.js';
import { cacheGet, cacheSet } from './_lib/redis.js';
import type { PressDraftResponse } from './_lib/types.js';

const DRAFT_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 jours

interface DraftRequestBody {
  id?: string;
  title?: string;
  source?: string;
  url?: string;
  summary?: string;
  force?: boolean;
}

async function generateWithGemini(prompt: string, apiKey: string): Promise<string> {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      apiKey
    )}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.65,
          responseMimeType: 'application/json',
        },
      }),
    }
  );

  if (!res.ok) {
    throw new Error(`Gemini API HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  return data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
}

async function generateWithPerplexity(prompt: string, apiKey: string): Promise<string> {
  const res = await fetch('https://api.perplexity.ai/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'sonar',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.65,
    }),
  });

  if (!res.ok) {
    throw new Error(`Perplexity API HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return data.choices?.[0]?.message?.content ?? '';
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!(await requireAuth(req, res))) return;
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Méthode non autorisée' });
  }

  try {
    const body =
      typeof req.body === 'string'
        ? (JSON.parse(req.body || '{}') as DraftRequestBody)
        : ((req.body ?? {}) as DraftRequestBody);

    if (!body.title || !body.source) {
      return res.status(400).json({ error: 'Titre et source de l’article requis.' });
    }

    const cacheKey = body.id ? `bp:press:draft:${body.id}` : null;
    if (cacheKey && !body.force) {
      const cached = await cacheGet<PressDraftResponse>(cacheKey);
      if (cached.data) {
        return res.status(200).json({ ...cached.data, cached: true });
      }
    }

    const geminiKey = process.env.GEMINI_API_KEY;
    const perplexityKey = process.env.PERPLEXITY_API_KEY;
    if (!geminiKey && !perplexityKey) {
      return res.status(400).json({
        error:
          'Ajoutez GEMINI_API_KEY (ou PERPLEXITY_API_KEY) dans Vercel pour activer la génération de posts IA.',
      });
    }

    const prompt = [
      'You are the Marketing Director of Bleu Provence, an acclaimed French fine-dining restaurant and Wine Spectator Grand Award wine cellar in Naples, Florida (Crayton Cove).',
      'Write refined, warm, understated luxury marketing copy in English (never cheesy, no excessive emojis — at most 1 or 2 subtle ones) to share the following press mention:',
      `- Headline: ${body.title}`,
      `- Publication: ${body.source}`,
      body.summary ? `- Excerpt: ${body.summary}` : '',
      body.url ? `- URL: ${body.url}` : '',
      '',
      'Return STRICT JSON ONLY with these exact keys:',
      '- "instagram": An engaging Instagram caption (2-3 short paragraphs, subtle Provençal elegance, invitation to reserve via Resy link in bio, and 5-7 relevant hashtags like #BleuProvence #NaplesFL #FrenchFineDining #WineSpectatorGrandAward).',
      '- "facebook": A slightly warmer, storytelling Facebook post (1 short paragraph + invitation to read the article and book a table via Resy).',
      '- "newsletterSubject": A refined Constant Contact email subject line (max 60 characters).',
      '- "newsletterBody": A short Constant Contact newsletter feature blurb (3-4 sentences).',
      '- "newsletterCta": Short button label (e.g. "Read the Feature & Reserve").',
    ]
      .filter(Boolean)
      .join('\n');

    const rawText = geminiKey
      ? await generateWithGemini(prompt, geminiKey)
      : await generateWithPerplexity(prompt, perplexityKey!);

    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('Réponse IA invalide (JSON introuvable).');
    }

    const parsed = JSON.parse(jsonMatch[0]) as Partial<PressDraftResponse>;
    const payload: PressDraftResponse = {
      instagram: parsed.instagram ?? '',
      facebook: parsed.facebook ?? '',
      newsletterSubject: parsed.newsletterSubject ?? '',
      newsletterBody: parsed.newsletterBody ?? '',
      newsletterCta: parsed.newsletterCta ?? 'Read the Feature',
      generatedAt: new Date().toISOString(),
      cached: false,
    };

    if (cacheKey) {
      await cacheSet(cacheKey, payload, DRAFT_TTL_SECONDS);
    }

    return res.status(200).json(payload);
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Erreur lors de la génération du post.',
    });
  }
}
