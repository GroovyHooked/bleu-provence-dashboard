import { GoogleGenAI } from '@google/genai';
import { recordAiUsage } from './ai-usage.js';
import type { AiFeatureSource, NewsletterContentType } from './types.js';

const EVENTS_GEMINI_MODEL = 'gemini-2.5-flash';

export interface ExtractedEvent {
  is_event: boolean;
  title: string;
  event_date: string | null;
  start_time: string | null;
  price: string | null;
  menu_details: string;
  summary: string;
  needs_clarification: boolean;
}

export interface GeneratedNewsletterCopy {
  contentType: NewsletterContentType;
  subject: string;
  preheader: string;
  eyebrow: string;
  headline: string;
  eventDateDisplay: string | null;
  bodyParagraphs: string[];
  ctaLabel: string;
}

const VALID_EVENT_CONTENT_TYPES: ReadonlySet<NewsletterContentType> = new Set([
  'event',
  'chef_special',
  'wine_tasting',
  'music_event',
  'holiday_event',
  'misc',
]);

const DEFAULT_EYEBROW_BY_TYPE: Record<NewsletterContentType, string> = {
  article: 'Journal & Stories',
  event: 'Upcoming Event',
  recipe: 'From Chef’s Kitchen',
  press: 'In the Press',
  chef_special: 'Chef’s Special',
  wine_tasting: 'Wine Tasting',
  music_event: 'Live Music',
  holiday_event: 'Holiday Celebration',
  misc: 'From Bleu Provence',
};

const DEFAULT_CTA_BY_TYPE: Record<NewsletterContentType, string> = {
  article: 'Read the Story',
  event: 'Reserve Your Table',
  recipe: 'Get the Recipe',
  press: 'Read the Feature',
  chef_special: 'View the Menu & Reserve',
  wine_tasting: 'Reserve Your Tasting',
  music_event: 'Reserve Your Table',
  holiday_event: 'Reserve for the Celebration',
  misc: 'Reserve Your Table',
};

const EXTRACTED_EVENT_JSON_SCHEMA = {
  type: 'object',
  properties: {
    is_event: {
      type: 'boolean',
      description:
        'true only if this email describes a customer-facing restaurant event, special dinner, wine tasting, holiday menu, chef special, or live music evening at Bleu Provence; false for routine admin, invoices, scheduling, HR, or operational emails.',
    },
    title: {
      type: 'string',
      description: 'Concise, clear event name (empty string if is_event is false).',
    },
    event_date: {
      type: ['string', 'null'],
      description:
        'Event date in strict YYYY-MM-DD format (infer the year from the email date if omitted), or null if no concrete date is provided.',
    },
    start_time: {
      type: ['string', 'null'],
      description: 'Start time formatted cleanly (e.g. "5:00 PM" or "6:30 PM"), or null if omitted.',
    },
    price: {
      type: ['string', 'null'],
      description: 'Price per guest or menu price (e.g. "$49.99" or "$125 per person"), or null if omitted.',
    },
    menu_details: {
      type: 'string',
      description:
        'Exact dish names (preserve French spellings), wines, pairings, courses, or specials mentioned in the email. Empty string if none.',
    },
    summary: {
      type: 'string',
      description:
        '2-3 sentence summary in French for the internal Notion calendar card (or brief reason why ignored if is_event is false).',
    },
    needs_clarification: {
      type: 'boolean',
      description:
        'true if the event date, time, pricing, or essential guest-facing details are missing or ambiguous.',
    },
  },
  required: [
    'is_event',
    'title',
    'event_date',
    'start_time',
    'price',
    'menu_details',
    'summary',
    'needs_clarification',
  ],
  additionalProperties: false,
} as const;

const NEWSLETTER_COPY_JSON_SCHEMA = {
  type: 'object',
  properties: {
    contentType: {
      type: 'string',
      enum: ['event', 'chef_special', 'wine_tasting', 'music_event', 'holiday_event', 'misc'],
      description: 'Most appropriate Bleu Provence newsletter category for this event.',
    },
    subject: {
      type: 'string',
      description: 'Refined, understated email subject line in English (max 60 characters, no emojis, no em dashes).',
    },
    preheader: {
      type: 'string',
      description: 'Concise inbox preview text in English (max 95 characters, no emojis, no em dashes).',
    },
    eyebrow: {
      type: 'string',
      description: 'Short category label (e.g. "Wine Tasting", "Upcoming Event", "Chef’s Special", "Holiday Celebration").',
    },
    headline: {
      type: 'string',
      description: 'Elegant editorial headline in English (max 70 characters, no em dashes).',
    },
    eventDateDisplay: {
      type: ['string', 'null'],
      description:
        'Formatted guest-facing date and time line for the email header (e.g. "Saturday, March 14 · 6:00 PM" or "Thursday, November 26 · Starting at 5:00 PM"), or null if unavailable.',
    },
    bodyParagraphs: {
      type: 'array',
      items: { type: 'string' },
      minItems: 2,
      maxItems: 4,
      description:
        '2 to 4 refined, sensory English paragraphs (2-3 sentences each) seamlessly weaving the event narrative, exact French dish names, wine pairings, pricing, and practical details.',
    },
    ctaLabel: {
      type: 'string',
      description: 'Short, refined call-to-action button label (e.g. "Reserve Your Table", "Reserve Your Tasting").',
    },
  },
  required: [
    'contentType',
    'subject',
    'preheader',
    'eyebrow',
    'headline',
    'eventDateDisplay',
    'bodyParagraphs',
    'ctaLabel',
  ],
  additionalProperties: false,
} as const;

const BLEU_PROVENCE_BRAND_VOICE_SYSTEM_PROMPT = [
  'You are the Editorial & Marketing Director of Bleu Provence in Naples, Florida.',
  '',
  'RESTAURANT IDENTITY:',
  '- Bleu Provence is a family-owned French gastronomic bistro in Crayton Cove, Old Naples, Florida, founded in 1999 by the Cariot family.',
  '- Kitchen led by Chef Gaspard Toulouppe, sourcing seasonal produce from Sanctuary Organic Farm.',
  '- Acclaimed 3,000+ bottle wine cellar honored with 11 consecutive Wine Spectator Grand Awards.',
  '',
  'BRAND VOICE & EDITORIAL RULES (STRICT):',
  '- Language: Refined, cultivated, timeless American English written for an affluent, discerning 55+ readership.',
  '- Tone: Literary, warm, and sensory, rooted in authenticity, terroir, hospitality, and family heritage.',
  '- Never use marketing hype, salesy urgency, casual slang, clichés, emojis, or excessive exclamation marks.',
  '- Always keep French dish names and culinary terms in authentic French (e.g., Coq au Vin, Bouillabaisse, Sauce Périgourdine, Magret de Canard) and weave subtle French touches (savoir-faire, terroir) naturally.',
  '- STRICT PUNCTUATION RULE: Never use em dashes (—) anywhere in the output (subject, preheader, eyebrow, headline, eventDateDisplay, bodyParagraphs, or ctaLabel). Use commas, colons, middle dots, or separate sentences instead.',
  '- Accuracy: Only mention dishes, wines, dates, times, and prices explicitly present in the provided Notion context. Never invent prices or unmentioned menu items.',
].join('\n');

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY manquant dans les variables d’environnement.');
  }
  return new GoogleGenAI({ apiKey });
}

function sanitizeNoEmDash(value: string): string {
  return value
    .replace(/\s*—\s*/g, ', ')
    .replace(/\s*–\s*/g, ' - ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function normalizeIsoDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const [y, m, d] = trimmed.split('-').map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== y ||
    parsed.getUTCMonth() !== m - 1 ||
    parsed.getUTCDate() !== d
  ) {
    return null;
  }
  return trimmed;
}

async function generateStructuredJson<T>(params: {
  prompt: string;
  systemInstruction?: string;
  schema: Record<string, unknown>;
  feature: AiFeatureSource;
  temperature?: number;
  maxOutputTokens?: number;
}): Promise<T> {
  const ai = getGeminiClient();
  const startedAt = Date.now();

  try {
    const response = await ai.models.generateContent({
      model: EVENTS_GEMINI_MODEL,
      contents: params.prompt,
      config: {
        ...(params.systemInstruction ? { systemInstruction: params.systemInstruction } : {}),
        responseMimeType: 'application/json',
        responseJsonSchema: params.schema,
        temperature: params.temperature ?? 0.2,
        maxOutputTokens: params.maxOutputTokens ?? 2048,
      },
    });

    const latencyMs = Date.now() - startedAt;
    const usage = response.usageMetadata;
    const text = response.text?.trim() ?? '';

    if (!text) {
      const errMsg = `Réponse Gemini vide (${EVENTS_GEMINI_MODEL}).`;
      await recordAiUsage({
        model: EVENTS_GEMINI_MODEL,
        requestedModel: EVENTS_GEMINI_MODEL,
        feature: params.feature,
        status: 'error',
        promptTokens: usage?.promptTokenCount,
        candidatesTokens: usage?.candidatesTokenCount,
        thoughtsTokens: usage?.thoughtsTokenCount,
        totalTokens: usage?.totalTokenCount,
        latencyMs,
        error: errMsg,
      });
      throw new Error(errMsg);
    }

    const parsed = JSON.parse(text) as T;

    await recordAiUsage({
      model: EVENTS_GEMINI_MODEL,
      requestedModel: EVENTS_GEMINI_MODEL,
      feature: params.feature,
      status: 'ok',
      promptTokens: usage?.promptTokenCount,
      candidatesTokens: usage?.candidatesTokenCount,
      thoughtsTokens: usage?.thoughtsTokenCount,
      totalTokens: usage?.totalTokenCount,
      latencyMs,
    });

    return parsed;
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const message = err instanceof Error ? err.message : 'Erreur Gemini API.';
    const isRateLimited =
      message.includes('429') || message.toUpperCase().includes('RESOURCE_EXHAUSTED');

    await recordAiUsage({
      model: EVENTS_GEMINI_MODEL,
      requestedModel: EVENTS_GEMINI_MODEL,
      feature: params.feature,
      status: isRateLimited ? 'rate_limited' : 'error',
      latencyMs,
      error: message,
    });

    throw err;
  }
}

export async function extractEventFromEmail(email: {
  from: string;
  subject: string;
  date: string;
  body: string;
}): Promise<ExtractedEvent> {
  const truncatedBody = email.body.slice(0, 12_000);

  const prompt = [
    'Analyze the following internal email sent to the Bleu Provence (Naples, FL) marketing team.',
    'Determine whether it announces or prepares a guest-facing restaurant event, special dinner, wine tasting, holiday menu, chef special, or live music evening.',
    'Routine internal operations, invoices, vendor orders, HR schedules, maintenance, or non-event chatter MUST return is_event: false.',
    'If a date omits the year, infer the most plausible upcoming year from the Email Date header.',
    'Write the "summary" field in clear, concise French (2-3 sentences) for an internal Notion calendar.',
    'Preserve exact French dish names and wine names in "menu_details".',
    '',
    `From: ${email.from}`,
    `Date: ${email.date}`,
    `Subject: ${email.subject}`,
    '',
    '--- EMAIL BODY ---',
    truncatedBody || '(Empty email body)',
  ].join('\n');

  const raw = await generateStructuredJson<ExtractedEvent>({
    prompt,
    schema: EXTRACTED_EVENT_JSON_SCHEMA as unknown as Record<string, unknown>,
    feature: 'press-watch',
    temperature: 0.1,
    maxOutputTokens: 1024,
  });

  const normalizedDate = normalizeIsoDate(raw.event_date);

  return {
    is_event: Boolean(raw.is_event),
    title: (raw.title ?? '').trim(),
    event_date: normalizedDate,
    start_time: raw.start_time?.trim() || null,
    price: raw.price?.trim() || null,
    menu_details: (raw.menu_details ?? '').trim(),
    summary: (raw.summary ?? '').trim(),
    needs_clarification: Boolean(raw.needs_clarification) || (Boolean(raw.is_event) && !normalizedDate),
  };
}

export async function generateNewsletterCopy(eventContext: {
  title: string;
  eventDate: string;
  pageContent: string;
}): Promise<GeneratedNewsletterCopy> {
  const truncatedContent = eventContext.pageContent.slice(0, 12_000);

  const prompt = [
    'Craft an English newsletter announcement for Bleu Provence based strictly on the Notion event dossier below.',
    'Structure the copy so it fits cleanly into Bleu Provence’s HTML newsletter template:',
    '- Pick the most fitting contentType among: event, chef_special, wine_tasting, music_event, holiday_event, misc.',
    '- Keep subject <= 60 characters, preheader <= 95 characters, headline <= 70 characters.',
    '- Format eventDateDisplay elegantly for American guests (e.g., "Saturday, March 14 · 6:00 PM" or "Thursday, November 26").',
    '- Write 2 to 4 crisp, atmospheric bodyParagraphs (2-3 sentences each) that naturally integrate the occasion, exact French dish names, cellar pairings, timing, and pricing when available.',
    '- Remember: ZERO em dashes (—), ZERO emojis, ZERO marketing hype.',
    '',
    `Event Title: ${eventContext.title}`,
    `Event Date (ISO): ${eventContext.eventDate}`,
    '',
    '--- NOTION PAGE CONTEXT ---',
    truncatedContent || '(No additional details in Notion page)',
  ].join('\n');

  const raw = await generateStructuredJson<GeneratedNewsletterCopy>({
    prompt,
    systemInstruction: BLEU_PROVENCE_BRAND_VOICE_SYSTEM_PROMPT,
    schema: NEWSLETTER_COPY_JSON_SCHEMA as unknown as Record<string, unknown>,
    feature: 'press-draft',
    temperature: 0.45,
    maxOutputTokens: 2048,
  });

  const contentType: NewsletterContentType = VALID_EVENT_CONTENT_TYPES.has(raw.contentType)
    ? raw.contentType
    : 'event';

  const cleanHeadline = sanitizeNoEmDash(raw.headline || eventContext.title).slice(0, 120);
  const cleanSubject = sanitizeNoEmDash(raw.subject || cleanHeadline).slice(0, 120);
  const cleanPreheader = sanitizeNoEmDash(raw.preheader || cleanHeadline).slice(0, 150);
  const cleanEyebrow = sanitizeNoEmDash(raw.eyebrow || DEFAULT_EYEBROW_BY_TYPE[contentType]);
  const cleanDateDisplay = raw.eventDateDisplay ? sanitizeNoEmDash(raw.eventDateDisplay) : null;
  const cleanParagraphs = (Array.isArray(raw.bodyParagraphs) ? raw.bodyParagraphs : [])
    .map((p) => sanitizeNoEmDash(String(p)))
    .filter((p) => p.length > 0);
  const cleanCtaLabel = sanitizeNoEmDash(raw.ctaLabel || DEFAULT_CTA_BY_TYPE[contentType]);

  return {
    contentType,
    subject: cleanSubject,
    preheader: cleanPreheader,
    eyebrow: cleanEyebrow,
    headline: cleanHeadline,
    eventDateDisplay: cleanDateDisplay,
    bodyParagraphs:
      cleanParagraphs.length > 0
        ? cleanParagraphs
        : [
            `Join us at Bleu Provence in Crayton Cove for ${cleanHeadline}, accompanied by selections from our Wine Spectator Grand Award cellar.`,
          ],
    ctaLabel: cleanCtaLabel,
  };
}
