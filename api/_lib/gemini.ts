import { recordAiUsage } from './ai-usage.js';
import type { AiFeatureSource, GeminiModelId } from './types.js';

const DEFAULT_GEMINI_MODELS = ['gemini-flash-lite-latest', 'gemini-flash-latest'];
const REQUEST_TIMEOUT_MS = 45_000;

export const ALLOWED_GEMINI_MODELS: ReadonlySet<Exclude<GeminiModelId, 'auto'>> = new Set([
  'gemini-helium',
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3-flash-preview',
  'gemma-4-31b-it',
  'gemma-4-26b-a4b-it',
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
  'gemini-4-carbon',
  'gemini-4-neon',
  'gemini-4-argon',
  'gemini-3.1-pro-preview',
]);

const THINKING_LEVEL_MODELS: ReadonlySet<string> = new Set([
  'gemini-helium',
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3-flash-preview',
  'gemini-4-carbon',
  'gemini-4-neon',
  'gemini-4-argon',
  'gemini-3.1-pro-preview',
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
  feature?: AiFeatureSource;
}

export interface GeminiGenerateResult {
  text: string;
  model: string;
}

interface GeminiPart {
  text?: string;
  thought?: boolean;
}

interface GeminiUsageMetadata {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  thoughtsTokenCount?: number;
  totalTokenCount?: number;
}

interface GeminiResponse {
  candidates?: Array<{
    content?: { parts?: GeminiPart[] };
    finishReason?: string;
  }>;
  usageMetadata?: GeminiUsageMetadata;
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
  const feature: AiFeatureSource = options.feature ?? 'press-watch';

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
    const startedAt = Date.now();
    const isGemma = model.startsWith('gemma-');

    try {
      const generationConfig: Record<string, unknown> = {
        maxOutputTokens: options.maxOutputTokens ?? 2048,
        ...(options.jsonMode && !isGemma ? { responseMimeType: 'application/json' } : {}),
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

      const latencyMs = Date.now() - startedAt;
      const data = (await res.json().catch(() => ({}))) as GeminiResponse;
      const usage = data.usageMetadata;

      if (res.ok) {
        const candidate = data.candidates?.[0];
        const finishReason = candidate?.finishReason;

        if (finishReason && finishReason !== 'STOP') {
          let errMsg = `Réponse Gemini incomplète (${model}, finishReason=${finishReason}).`;
          if (finishReason === 'MAX_TOKENS') {
            errMsg = `Réponse Gemini tronquée (${model}, finishReason=MAX_TOKENS).`;
          } else if (finishReason === 'SAFETY' || finishReason === 'PROHIBITED_CONTENT') {
            errMsg = `Réponse Gemini bloquée (${model}, finishReason=${finishReason}).`;
          }
          await recordAiUsage({
            model,
            requestedModel,
            feature,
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

        const parts = candidate?.content?.parts ?? [];
        const text = parts
          .filter((part) => !part.thought && typeof part.text === 'string')
          .map((part) => part.text)
          .join('')
          .trim();

        if (!text) {
          const errMsg = `Réponse Gemini vide (${model}${finishReason ? `, finishReason=${finishReason}` : ''}).`;
          await recordAiUsage({
            model,
            requestedModel,
            feature,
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

        await recordAiUsage({
          model,
          requestedModel,
          feature,
          status: 'ok',
          promptTokens: usage?.promptTokenCount,
          candidatesTokens: usage?.candidatesTokenCount,
          thoughtsTokens: usage?.thoughtsTokenCount,
          totalTokens: usage?.totalTokenCount,
          latencyMs,
        });

        return { text, model };
      }

      const detail = data.error?.message
        ? `${res.status} — ${data.error.message}`
        : `HTTP ${res.status}`;
      lastError = `Gemini API (${model}) : ${detail}`;

      const isRateLimited =
        res.status === 429 || data.error?.status === 'RESOURCE_EXHAUSTED';

      await recordAiUsage({
        model,
        requestedModel,
        feature,
        status: isRateLimited ? 'rate_limited' : 'error',
        promptTokens: usage?.promptTokenCount,
        candidatesTokens: usage?.candidatesTokenCount,
        thoughtsTokens: usage?.thoughtsTokenCount,
        totalTokens: usage?.totalTokenCount,
        latencyMs,
        error: lastError,
      });

      if (res.status !== 404) {
        throw new Error(lastError);
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        const latencyMs = Date.now() - startedAt;
        lastError = `Timeout Gemini (${model}, >${REQUEST_TIMEOUT_MS / 1000}s)`;
        await recordAiUsage({
          model,
          requestedModel,
          feature,
          status: 'error',
          latencyMs,
          error: lastError,
        });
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

