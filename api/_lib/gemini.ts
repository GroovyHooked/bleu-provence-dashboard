import type { GeminiModelId } from './types.js';

const DEFAULT_GEMINI_MODELS = ['gemini-flash-lite-latest', 'gemini-flash-latest'];
const REQUEST_TIMEOUT_MS = 45_000;

export const ALLOWED_GEMINI_MODELS: ReadonlySet<Exclude<GeminiModelId, 'auto'>> = new Set([
  'gemini-helium',
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
]);

const THINKING_LEVEL_MODELS: ReadonlySet<string> = new Set([
  'gemini-helium',
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
]);

export function parseGeminiModel(raw: unknown): GeminiModelId {
  if (typeof raw !== 'string') return 'auto';
  const trimmed = raw.trim();
  if (trimmed === 'auto') return 'auto';
  if (ALLOWED_GEMINI_MODELS.has(trimmed as Exclude<GeminiModelId, 'auto'>)) {
    return trimmed as GeminiModelId;
  }
  return 'auto';
}

interface GeminiGenerateOptions {
  prompt: string;
  model?: GeminiModelId;
  temperature?: number;
  jsonMode?: boolean;
  maxOutputTokens?: number;
}

export interface GeminiGenerateResult {
  text: string;
  model: string;
}

interface GeminiPart {
  text?: string;
  thought?: boolean;
}

interface GeminiResponse {
  candidates?: Array<{
    content?: { parts?: GeminiPart[] };
    finishReason?: string;
  }>;
  error?: { message?: string; status?: string };
}

export async function generateGeminiResult(
  options: GeminiGenerateOptions
): Promise<GeminiGenerateResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY manquant dans les variables d’environnement Vercel.');
  }

  const requestedModel = parseGeminiModel(options.model);
  const configuredModel = process.env.GEMINI_MODEL?.trim();

  const modelsToTry =
    requestedModel !== 'auto'
      ? [requestedModel]
      : configuredModel
        ? [configuredModel, ...DEFAULT_GEMINI_MODELS.filter((m) => m !== configuredModel)]
        : DEFAULT_GEMINI_MODELS;

  let lastError = 'Gemini API indisponible.';

  for (const model of modelsToTry) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const generationConfig: Record<string, unknown> = {
        maxOutputTokens: options.maxOutputTokens ?? 2048,
        ...(options.jsonMode ? { responseMimeType: 'application/json' } : {}),
        ...(THINKING_LEVEL_MODELS.has(model)
          ? { thinkingConfig: { thinkingLevel: 'LOW' } }
          : {}),
      };

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent`,
        {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: options.prompt }] }],
            generationConfig,
          }),
        }
      );

      const data = (await res.json().catch(() => ({}))) as GeminiResponse;

      if (res.ok) {
        const candidate = data.candidates?.[0];
        const finishReason = candidate?.finishReason;

        if (finishReason && finishReason !== 'STOP') {
          if (finishReason === 'MAX_TOKENS') {
            throw new Error(
              `Réponse Gemini tronquée (${model}, finishReason=MAX_TOKENS).`
            );
          }
          if (finishReason === 'SAFETY' || finishReason === 'PROHIBITED_CONTENT') {
            throw new Error(
              `Réponse Gemini bloquée (${model}, finishReason=${finishReason}).`
            );
          }
          throw new Error(
            `Réponse Gemini incomplète (${model}, finishReason=${finishReason}).`
          );
        }

        const parts = candidate?.content?.parts ?? [];
        const text = parts
          .filter((part) => !part.thought && typeof part.text === 'string')
          .map((part) => part.text)
          .join('')
          .trim();

        if (!text) {
          throw new Error(
            `Réponse Gemini vide (${model}${finishReason ? `, finishReason=${finishReason}` : ''}).`
          );
        }
        return { text, model };
      }

      const detail = data.error?.message
        ? `${res.status} — ${data.error.message}`
        : `HTTP ${res.status}`;
      lastError = `Gemini API (${model}) : ${detail}`;

      if (res.status !== 404) {
        throw new Error(lastError);
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        lastError = `Timeout Gemini (${model}, >${REQUEST_TIMEOUT_MS / 1000}s)`;
        continue;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error(lastError);
}

export async function generateGeminiText(options: GeminiGenerateOptions): Promise<string> {
  const result = await generateGeminiResult(options);
  return result.text;
}

