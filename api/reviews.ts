import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth } from './_lib/auth.js';
import type { GbpReview, GbpReviewsResponse, ReviewReplyResponse } from './_lib/types.js';

function buildDemoReviews(error?: string): GbpReviewsResponse {
  const now = Date.now();
  const reviews: GbpReview[] = [
    {
      id: 'demo-rev-1',
      author: 'Margaret W.',
      rating: 5,
      relativeTime: 'il y a 2 jours',
      publishedAt: new Date(now - 1000 * 60 * 60 * 48).toISOString(),
      text: 'An unforgettable evening in Crayton Cove. The bouillabaisse and the sommelier’s Bandol pairing were extraordinary. Truly the finest French table in Naples.',
      needsAttention: false,
    },
    {
      id: 'demo-rev-2',
      author: 'David T.',
      rating: 3,
      relativeTime: 'il y a 5 jours',
      publishedAt: new Date(now - 1000 * 60 * 60 * 120).toISOString(),
      text: 'Food and wine cellar are superb as always, though we waited 25 minutes past our 7:30 PM Resy reservation for our garden table to be ready.',
      needsAttention: true,
    },
    {
      id: 'demo-rev-3',
      author: 'Caroline L.',
      rating: 5,
      relativeTime: 'il y a 1 semaine',
      publishedAt: new Date(now - 1000 * 60 * 60 * 170).toISOString(),
      text: 'Celebrated our anniversary here. Duck à l’orange was perfection and the service felt genuinely Provençal — warm, unhurried, and attentive.',
      needsAttention: false,
    },
  ];

  return {
    configured: false,
    placeName: 'Bleu Provence',
    rating: 4.6,
    totalReviews: 1248,
    googleMapsUri: 'https://www.google.com/maps/search/?api=1&query=Bleu+Provence+Naples+FL',
    lowRatingCount: reviews.filter((r) => r.needsAttention).length,
    reviews,
    error,
  };
}

interface PlacesApiReview {
  name?: string;
  relativePublishTimeDescription?: string;
  rating?: number;
  text?: { text?: string };
  originalText?: { text?: string };
  authorAttribution?: { displayName?: string };
  publishTime?: string;
}

interface PlacesApiResponse {
  displayName?: { text?: string };
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  reviews?: PlacesApiReview[];
  error?: { message?: string };
}

async function generateReviewReply(
  author: string,
  rating: number,
  text: string
): Promise<string> {
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!geminiKey) {
    throw new Error('Ajoutez GEMINI_API_KEY dans Vercel pour générer des brouillons de réponse.');
  }

  const toneNote =
    rating <= 3
      ? 'This is a 1–3 star review. Be gracious, empathetic, never defensive, acknowledge the specific concern sincerely, and warmly invite the guest to reach out directly to our management team so we may make their next visit truly memorable.'
      : 'This is a 4–5 star review. Express warm, genuine Provençal gratitude, reference one specific detail they mentioned, and invite them back soon.';

  const prompt = [
    'You are writing an official Google Business Profile owner reply on behalf of Bleu Provence (French fine-dining restaurant & Wine Spectator Grand Award cellar in Naples, FL).',
    toneNote,
    'Keep the reply concise (3-4 sentences), natural, refined English, signed "Warmly, The Bleu Provence Team". Return plain text only (no markdown, no quotes).',
    '',
    `Guest: ${author}`,
    `Rating: ${rating}/5`,
    `Review: ${text || '(No written comment, star rating only)'}`,
  ].join('\n');

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      geminiKey
    )}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.5 },
      }),
    }
  );

  if (!res.ok) {
    throw new Error(`Gemini API HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const reply = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!reply) {
    throw new Error('Réponse IA vide.');
  }
  return reply;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!(await requireAuth(req, res))) return;

  if (req.method === 'POST') {
    try {
      const body =
        typeof req.body === 'string'
          ? (JSON.parse(req.body || '{}') as { author?: string; rating?: number; text?: string })
          : ((req.body ?? {}) as { author?: string; rating?: number; text?: string });

      const author = body.author ?? 'Guest';
      const rating = typeof body.rating === 'number' ? body.rating : 5;
      const text = body.text ?? '';

      const reply = await generateReviewReply(author, rating, text);
      const payload: ReviewReplyResponse = {
        reply,
        generatedAt: new Date().toISOString(),
      };
      return res.status(200).json(payload);
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Erreur lors de la génération de la réponse.',
      });
    }
  }

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Méthode non autorisée' });
  }

  const placeId = process.env.GBP_PLACE_ID;
  const apiKey = process.env.GOOGLE_PLACES_API_KEY ?? process.env.PAGESPEED_API_KEY;

  if (!placeId || !apiKey) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(buildDemoReviews());
  }

  try {
    const url = `https://places.googleapis.com/v1/places/${encodeURIComponent(
      placeId
    )}?languageCode=fr`;

    const response = await fetch(url, {
      headers: {
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'displayName,rating,userRatingCount,reviews,googleMapsUri',
      },
    });

    const data = (await response.json()) as PlacesApiResponse;
    if (!response.ok || data.error) {
      throw new Error(data.error?.message ?? `Places API HTTP ${response.status}`);
    }

    const reviews: GbpReview[] = (data.reviews ?? []).map((r, idx) => {
      const rating = r.rating ?? 5;
      return {
        id: r.name ?? `gbp-${idx}`,
        author: r.authorAttribution?.displayName ?? 'Client Google',
        rating,
        relativeTime: r.relativePublishTimeDescription ?? '',
        publishedAt: r.publishTime ?? new Date().toISOString(),
        text: r.originalText?.text ?? r.text?.text ?? '',
        needsAttention: rating <= 3,
      };
    });

    reviews.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());

    const payload: GbpReviewsResponse = {
      configured: true,
      placeName: data.displayName?.text ?? 'Bleu Provence',
      rating: Number((data.rating ?? 0).toFixed(2)),
      totalReviews: data.userRatingCount ?? 0,
      googleMapsUri:
        data.googleMapsUri ??
        'https://www.google.com/maps/search/?api=1&query=Bleu+Provence+Naples+FL',
      lowRatingCount: reviews.filter((r) => r.needsAttention).length,
      reviews,
    };

    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(payload);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur Google Places API';
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(buildDemoReviews(message));
  }
}
