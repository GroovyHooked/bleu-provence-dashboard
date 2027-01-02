import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth } from './_lib/auth.js';
import { generateGeminiResult, parseGeminiModel } from './_lib/gemini.js';
import { cacheGet, cacheSet } from './_lib/redis.js';
import type {
  GbpReview,
  GbpReviewFilter,
  GbpReviewSort,
  GbpReviewsResponse,
  GeminiModelId,
  PublishReviewReplyResponse,
  ReviewReplyResponse,
} from './_lib/types.js';

const DEFAULT_MAPS_URI =
  'https://www.google.com/maps/search/?api=1&query=Bleu+Provence+Naples+FL';
const GBP_META_CACHE_KEY = 'bp:gbp:location-meta:v1';
const GBP_META_TTL_SEC = 60 * 60 * 24; // 24h

interface GbpLocationMeta {
  accountId: string;
  locationId: string;
  placeName: string;
  googleMapsUri: string;
}

function parseSort(raw: unknown): GbpReviewSort {
  if (raw === 'lowest' || raw === 'highest' || raw === 'recent') return raw;
  return 'recent';
}

function parseFilter(raw: unknown): GbpReviewFilter {
  if (raw === 'low' || raw === 'unreplied' || raw === 'all') return raw;
  return 'all';
}

function normalizeAccountId(raw: string): string {
  return raw.trim().replace(/^accounts\//, '').split('/')[0];
}

function normalizeLocationId(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/(?:^|\/)locations\/([^/]+)/);
  return match ? match[1] : trimmed;
}

function formatRelativeTimeFr(iso: string): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "à l'instant";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `il y a ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `il y a ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'hier';
  if (diffDays < 7) return `il y a ${diffDays} jours`;
  const diffWeeks = Math.floor(diffDays / 7);
  if (diffWeeks < 5) return `il y a ${diffWeeks} semaine${diffWeeks > 1 ? 's' : ''}`;
  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12) return `il y a ${diffMonths} mois`;
  const diffYears = Math.floor(diffDays / 365);
  return `il y a ${diffYears} an${diffYears > 1 ? 's' : ''}`;
}

function starRatingToNumber(starRating?: string): number {
  switch (starRating) {
    case 'ONE':
      return 1;
    case 'TWO':
      return 2;
    case 'THREE':
      return 3;
    case 'FOUR':
      return 4;
    case 'FIVE':
    default:
      return 5;
  }
}

function sortAndFilterReviews(
  allReviews: GbpReview[],
  sort: GbpReviewSort,
  filter: GbpReviewFilter
): { reviews: GbpReview[]; lowRatingCount: number; unrepliedCount: number } {
  const lowRatingCount = allReviews.filter((r) => r.rating <= 3 && !r.reply).length;
  const unrepliedCount = allReviews.filter((r) => !r.reply).length;

  let filtered = [...allReviews];
  if (filter === 'low') {
    filtered = filtered.filter((r) => r.rating <= 3);
  } else if (filter === 'unreplied') {
    filtered = filtered.filter((r) => !r.reply);
  }

  filtered.sort((a, b) => {
    if (sort === 'lowest') {
      if (a.rating !== b.rating) return a.rating - b.rating;
      return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
    }
    if (sort === 'highest') {
      if (a.rating !== b.rating) return b.rating - a.rating;
      return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
    }
    return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
  });

  return { reviews: filtered, lowRatingCount, unrepliedCount };
}

function buildDemoReviews(
  sort: GbpReviewSort,
  filter: GbpReviewFilter,
  error?: string
): GbpReviewsResponse {
  const now = Date.now();
  const rawReviews: GbpReview[] = [
    {
      id: 'demo-rev-1',
      author: 'Margaret W.',
      rating: 5,
      relativeTime: 'il y a 2 jours',
      publishedAt: new Date(now - 1000 * 60 * 60 * 48).toISOString(),
      text: 'An unforgettable evening in Crayton Cove. The bouillabaisse and the sommelier’s Bandol pairing were extraordinary. Truly the finest French table in Naples.',
      needsAttention: false,
      reply: {
        comment:
          'Thank you so much, Margaret! We are thrilled that you enjoyed the bouillabaisse and our Bandol selection. We look forward to welcoming you back soon. Warmly, The Bleu Provence Team',
        updatedAt: new Date(now - 1000 * 60 * 60 * 24).toISOString(),
      },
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
    {
      id: 'demo-rev-4',
      author: 'Richard M.',
      rating: 2,
      relativeTime: 'il y a 2 semaines',
      publishedAt: new Date(now - 1000 * 60 * 60 * 336).toISOString(),
      text: 'Very noisy patio on Saturday night and our appetizers took over 40 minutes to arrive. Expected smoother pacing at this price point.',
      needsAttention: true,
    },
  ];

  const { reviews, lowRatingCount, unrepliedCount } = sortAndFilterReviews(
    rawReviews,
    sort,
    filter
  );

  return {
    configured: false,
    source: 'demo',
    placeName: 'Bleu Provence',
    rating: 4.6,
    totalReviews: 1248,
    googleMapsUri: DEFAULT_MAPS_URI,
    lowRatingCount,
    unrepliedCount,
    sort,
    filter,
    reviews,
    error,
  };
}

// =============================================================================
// Google Business Profile API (OAuth2 Refresh Token)
// =============================================================================

function getGbpOAuthCredentials(): {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
} | null {
  const clientId = (
    process.env.GBP_OAUTH_CLIENT_ID?.trim() ||
    process.env.GSC_OAUTH_CLIENT_ID?.trim() ||
    ''
  );
  const clientSecret = (
    process.env.GBP_OAUTH_CLIENT_SECRET?.trim() ||
    process.env.GSC_OAUTH_CLIENT_SECRET?.trim() ||
    ''
  );
  const refreshToken = process.env.GBP_OAUTH_REFRESH_TOKEN?.trim() || '';
  if (!clientId || !clientSecret || !refreshToken) return null;
  return { clientId, clientSecret, refreshToken };
}

async function getGbpAccessToken(): Promise<string | null> {
  const creds = getGbpOAuthCredentials();
  if (!creds) return null;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      refresh_token: creds.refreshToken,
      grant_type: 'refresh_token',
    }).toString(),
  });

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const errJson = (await res.json()) as { error_description?: string; error?: string };
      if (errJson.error_description || errJson.error) {
        detail = `${detail} — ${errJson.error_description ?? errJson.error}`;
      }
    } catch {
      // ignore parse failure
    }
    throw new Error(`OAuth Refresh GBP échoué (${detail})`);
  }

  const data = (await res.json()) as { access_token: string };
  return data.access_token;
}

async function resolveGbpLocationMeta(accessToken: string): Promise<GbpLocationMeta> {
  const envAccount = process.env.GBP_ACCOUNT_ID;
  const envLocation = process.env.GBP_LOCATION_ID;

  if (envAccount && envLocation) {
    return {
      accountId: normalizeAccountId(envAccount),
      locationId: normalizeLocationId(envLocation),
      placeName: 'Bleu Provence',
      googleMapsUri: DEFAULT_MAPS_URI,
    };
  }

  const cached = await cacheGet<GbpLocationMeta>(GBP_META_CACHE_KEY);
  if (cached.data) return cached.data;

  // 1. Discover GBP account
  let accountId = envAccount ? normalizeAccountId(envAccount) : '';
  if (!accountId) {
    const accRes = await fetch(
      'https://mybusinessaccountmanagement.googleapis.com/v1/accounts',
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    const accData = (await accRes.json()) as {
      accounts?: Array<{ name?: string; accountName?: string }>;
      error?: { message?: string };
    };
    if (!accRes.ok || accData.error) {
      throw new Error(
        accData.error?.message ?? `GBP Accounts API HTTP ${accRes.status}`
      );
    }
    const firstAccount = accData.accounts?.[0]?.name;
    if (!firstAccount) {
      throw new Error(
        'Aucun compte Google Business Profile trouvé pour ce token OAuth.'
      );
    }
    accountId = normalizeAccountId(firstAccount);
  }

  // 2. Discover GBP location
  let locationId = envLocation ? normalizeLocationId(envLocation) : '';
  let placeName = 'Bleu Provence';
  let googleMapsUri = DEFAULT_MAPS_URI;

  if (!locationId) {
    const locUrl = `https://mybusinessbusinessinformation.googleapis.com/v1/accounts/${encodeURIComponent(
      accountId
    )}/locations?readMask=name,title,metadata&pageSize=20`;
    const locRes = await fetch(locUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const locData = (await locRes.json()) as {
      locations?: Array<{
        name?: string;
        title?: string;
        metadata?: { mapsUri?: string };
      }>;
      error?: { message?: string };
    };
    if (!locRes.ok || locData.error) {
      throw new Error(
        locData.error?.message ?? `GBP Locations API HTTP ${locRes.status}`
      );
    }
    const locations = locData.locations ?? [];
    if (locations.length === 0) {
      throw new Error(
        'Aucune fiche établissement trouvée dans ce compte Google Business Profile.'
      );
    }
    const preferred =
      locations.find((l) => l.title?.toLowerCase().includes('bleu provence')) ??
      locations[0];
    locationId = normalizeLocationId(preferred.name ?? '');
    placeName = preferred.title ?? 'Bleu Provence';
    googleMapsUri = preferred.metadata?.mapsUri ?? DEFAULT_MAPS_URI;
  }

  const meta: GbpLocationMeta = {
    accountId,
    locationId,
    placeName,
    googleMapsUri,
  };
  await cacheSet(GBP_META_CACHE_KEY, meta, GBP_META_TTL_SEC);
  return meta;
}

interface GbpApiReviewItem {
  name?: string;
  reviewId?: string;
  reviewer?: {
    displayName?: string;
    isAnonymous?: boolean;
  };
  starRating?: string;
  comment?: string;
  createTime?: string;
  updateTime?: string;
  reviewReply?: {
    comment?: string;
    updateTime?: string;
  };
}

interface GbpApiReviewsResponse {
  reviews?: GbpApiReviewItem[];
  averageRating?: number;
  totalReviewCount?: number;
  nextPageToken?: string;
  error?: { message?: string };
}

async function fetchFromGbpApi(
  accessToken: string,
  sort: GbpReviewSort,
  filter: GbpReviewFilter,
  pageToken?: string
): Promise<GbpReviewsResponse> {
  const meta = await resolveGbpLocationMeta(accessToken);

  const orderBy =
    sort === 'lowest'
      ? 'rating'
      : sort === 'highest'
        ? 'rating desc'
        : 'updateTime desc';

  const pageSize = filter === 'all' ? '25' : '50';
  const params = new URLSearchParams({
    pageSize,
    orderBy,
  });
  if (pageToken) {
    params.set('pageToken', pageToken);
  }

  const url = `https://mybusiness.googleapis.com/v4/accounts/${encodeURIComponent(
    meta.accountId
  )}/locations/${encodeURIComponent(meta.locationId)}/reviews?${params.toString()}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  const data = (await res.json()) as GbpApiReviewsResponse;
  if (!res.ok || data.error) {
    throw new Error(data.error?.message ?? `GBP Reviews API HTTP ${res.status}`);
  }

  const mapped: GbpReview[] = (data.reviews ?? []).map((r, idx) => {
    const rating = starRatingToNumber(r.starRating);
    const publishedAt = r.updateTime ?? r.createTime ?? new Date().toISOString();
    const reply = r.reviewReply?.comment
      ? {
          comment: r.reviewReply.comment,
          updatedAt: r.reviewReply.updateTime ?? publishedAt,
        }
      : undefined;

    return {
      id: r.reviewId ?? r.name ?? `gbp-${idx}`,
      reviewName: r.name,
      author: r.reviewer?.isAnonymous
        ? 'Client anonyme'
        : (r.reviewer?.displayName ?? 'Client Google'),
      rating,
      relativeTime: formatRelativeTimeFr(publishedAt),
      publishedAt,
      text: r.comment ?? '',
      needsAttention: rating <= 3 && !reply,
      reply,
    };
  });

  const { reviews, lowRatingCount, unrepliedCount } = sortAndFilterReviews(
    mapped,
    sort,
    filter
  );

  return {
    configured: true,
    source: 'gbp',
    placeName: meta.placeName,
    rating: Number((data.averageRating ?? 0).toFixed(2)),
    totalReviews: data.totalReviewCount ?? mapped.length,
    googleMapsUri: meta.googleMapsUri,
    lowRatingCount,
    unrepliedCount,
    sort,
    filter,
    nextPageToken: data.nextPageToken,
    reviews,
  };
}

// =============================================================================
// Fallback: Google Places API (New) — limited to 5 most relevant reviews
// =============================================================================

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

async function fetchFromPlacesApi(
  placeId: string,
  apiKey: string,
  sort: GbpReviewSort,
  filter: GbpReviewFilter
): Promise<GbpReviewsResponse> {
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

  const mapped: GbpReview[] = (data.reviews ?? []).map((r, idx) => {
    const rating = r.rating ?? 5;
    return {
      id: r.name ?? `places-${idx}`,
      author: r.authorAttribution?.displayName ?? 'Client Google',
      rating,
      relativeTime: r.relativePublishTimeDescription ?? '',
      publishedAt: r.publishTime ?? new Date().toISOString(),
      text: r.originalText?.text ?? r.text?.text ?? '',
      needsAttention: rating <= 3,
    };
  });

  const { reviews, lowRatingCount, unrepliedCount } = sortAndFilterReviews(
    mapped,
    sort,
    filter
  );

  return {
    configured: true,
    source: 'places',
    placeName: data.displayName?.text ?? 'Bleu Provence',
    rating: Number((data.rating ?? 0).toFixed(2)),
    totalReviews: data.userRatingCount ?? 0,
    googleMapsUri: data.googleMapsUri ?? DEFAULT_MAPS_URI,
    lowRatingCount,
    unrepliedCount,
    sort,
    filter,
    reviews,
  };
}

// =============================================================================
// Gemini AI Reply Draft
// =============================================================================

async function generateReviewReply(
  author: string,
  rating: number,
  text: string,
  model?: GeminiModelId,
  inviteContact = false
): Promise<{ text: string; model: string }> {
  const toneNote =
    rating <= 3
      ? inviteContact
        ? 'This is a 1–3 star review. Be gracious, empathetic, never defensive, acknowledge the specific concern sincerely, and warmly invite the guest to reach out directly to our management team so we may make their next visit truly memorable.'
        : 'This is a 1–3 star review. Be gracious, empathetic, never defensive, and acknowledge the specific concern sincerely. IMPORTANT: Do NOT invite the guest to contact, email, call, message, or reach out to our team or management (no call-to-action to get in touch).'
      : inviteContact
        ? 'This is a 4–5 star review. Express warm, genuine Provençal gratitude, reference one specific detail they mentioned, warmly invite them to reach out directly to our team for any future visit or special request, and invite them back soon.'
        : 'This is a 4–5 star review. Express warm, genuine Provençal gratitude, reference one specific detail they mentioned, and invite them back soon. IMPORTANT: Do NOT invite the guest to contact, email, call, message, or reach out to our team or management (no call-to-action to get in touch).';

  const prompt = [
    'You are writing an official Google Business Profile owner reply on behalf of Bleu Provence (French fine-dining restaurant & Wine Spectator Grand Award cellar in Naples, FL).',
    toneNote,
    'IMPORTANT: Reply in the EXACT SAME LANGUAGE as the guest review (if the review is in French, reply in refined French signed "Chaleureusement, L\'équipe Bleu Provence"; if in English, reply in refined English signed "Warmly, The Bleu Provence Team").',
    'STRICT PUNCTUATION RULE: Never use em dashes (—) anywhere in the reply. Use commas, colons, or separate sentences instead.',
    'Keep the reply concise (3-4 sentences). Return plain text only (no markdown, no quotes).',
    '',
    `Guest: ${author}`,
    `Rating: ${rating}/5`,
    `Review: ${text || '(No written comment, star rating only)'}`,
  ].join('\n');

  const result = await generateGeminiResult({
    prompt,
    model,
    maxOutputTokens: 2048,
    feature: 'reviews',
  });
  const bodyWithoutSignature = result.text
    .replace(/(?:warmly|chaleureusement),?\s*(?:the\s+bleu\s+provence\s+team|l['’]équipe\s+bleu\s+provence)\.?$/i, '')
    .trim();

  if (bodyWithoutSignature.length < 40) {
    throw new Error(
      `Réponse Gemini incomplète (${result.model}) : texte trop court ou signature seule.`
    );
  }

  return result;
}

// =============================================================================
// Handler
// =============================================================================

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!(await requireAuth(req, res))) return;

  // POST: Generate AI reply draft
  if (req.method === 'POST') {
    try {
      const body =
        typeof req.body === 'string'
          ? (JSON.parse(req.body || '{}') as {
              author?: string;
              rating?: number;
              text?: string;
              model?: GeminiModelId;
              inviteContact?: boolean;
            })
          : ((req.body ?? {}) as {
              author?: string;
              rating?: number;
              text?: string;
              model?: GeminiModelId;
              inviteContact?: boolean;
            });

      const author = body.author ?? 'Guest';
      const rating = typeof body.rating === 'number' ? body.rating : 5;
      const text = body.text ?? '';
      const selectedModel = parseGeminiModel(body.model);
      const inviteContact =
        typeof body.inviteContact === 'boolean' ? body.inviteContact : false;

      const generated = await generateReviewReply(
        author,
        rating,
        text,
        selectedModel,
        inviteContact
      );
      const payload: ReviewReplyResponse = {
        reply: generated.text,
        generatedAt: new Date().toISOString(),
        model: generated.model,
      };
      return res.status(200).json(payload);
    } catch (err) {
      return res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Erreur lors de la génération de la réponse.',
      });
    }
  }

  // PUT: Publish owner reply directly via Google Business Profile API
  if (req.method === 'PUT') {
    try {
      const body =
        typeof req.body === 'string'
          ? (JSON.parse(req.body || '{}') as { reviewName?: string; comment?: string })
          : ((req.body ?? {}) as { reviewName?: string; comment?: string });

      const reviewName = body.reviewName?.trim() ?? '';
      const comment = body.comment?.trim() ?? '';

      if (!/^accounts\/[^/]+\/locations\/[^/]+\/reviews\/[^/]+$/.test(reviewName)) {
        return res.status(400).json({
          error: 'Identifiant d’avis Google Business Profile invalide.',
        });
      }
      if (!comment) {
        return res.status(400).json({ error: 'Le texte de réponse est vide.' });
      }

      const accessToken = await getGbpAccessToken();
      if (!accessToken) {
        return res.status(400).json({
          error:
            'Google Business Profile OAuth non configuré (GBP_OAUTH_REFRESH_TOKEN manquant).',
        });
      }

      const replyUrl = `https://mybusiness.googleapis.com/v4/${reviewName}/reply`;
      const gbpRes = await fetch(replyUrl, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ comment }),
      });

      const gbpData = (await gbpRes.json()) as {
        comment?: string;
        updateTime?: string;
        error?: { message?: string };
      };

      if (!gbpRes.ok || gbpData.error) {
        throw new Error(
          gbpData.error?.message ?? `Publication GBP échouée (HTTP ${gbpRes.status})`
        );
      }

      const payload: PublishReviewReplyResponse = {
        ok: true,
        reply: {
          comment: gbpData.comment ?? comment,
          updatedAt: gbpData.updateTime ?? new Date().toISOString(),
        },
      };
      return res.status(200).json(payload);
    } catch (err) {
      return res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Erreur lors de la publication de la réponse.',
      });
    }
  }

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, POST, PUT');
    return res.status(405).json({ error: 'Méthode non autorisée' });
  }

  const sort = parseSort(Array.isArray(req.query.sort) ? req.query.sort[0] : req.query.sort);
  const filter = parseFilter(
    Array.isArray(req.query.filter) ? req.query.filter[0] : req.query.filter
  );
  const pageTokenRaw = Array.isArray(req.query.pageToken)
    ? req.query.pageToken[0]
    : req.query.pageToken;
  const pageToken =
    typeof pageTokenRaw === 'string' && pageTokenRaw.trim().length > 0
      ? pageTokenRaw.trim()
      : undefined;

  res.setHeader('Cache-Control', 'no-store');

  // 1. Primary: Google Business Profile API (full reviews, native sort & pagination)
  if (getGbpOAuthCredentials()) {
    try {
      const accessToken = await getGbpAccessToken();
      if (accessToken) {
        const payload = await fetchFromGbpApi(accessToken, sort, filter, pageToken);
        return res.status(200).json(payload);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Erreur Google Business Profile API';
      // Fall through to Places API if configured, otherwise show demo with error
      const placeId = process.env.GBP_PLACE_ID;
      const apiKey = process.env.GOOGLE_PLACES_API_KEY ?? process.env.PAGESPEED_API_KEY;
      if (placeId && apiKey) {
        try {
          const fallback = await fetchFromPlacesApi(placeId, apiKey, sort, filter);
          return res.status(200).json({ ...fallback, error: `GBP API : ${message}` });
        } catch {
          // ignore secondary error
        }
      }
      return res.status(200).json(buildDemoReviews(sort, filter, message));
    }
  }

  // 2. Fallback: Google Places API (New) — up to 5 reviews
  const placeId = process.env.GBP_PLACE_ID;
  const apiKey = process.env.GOOGLE_PLACES_API_KEY ?? process.env.PAGESPEED_API_KEY;
  if (placeId && apiKey) {
    try {
      const payload = await fetchFromPlacesApi(placeId, apiKey, sort, filter);
      return res.status(200).json(payload);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur Google Places API';
      return res.status(200).json(buildDemoReviews(sort, filter, message));
    }
  }

  // 3. Preview / Demo mode
  return res.status(200).json(buildDemoReviews(sort, filter));
}
