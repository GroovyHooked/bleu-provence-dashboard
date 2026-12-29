const DEFAULT_GEMINI_MODELS = ['gemini-flash-lite-latest', 'gemini-flash-latest'];
const REQUEST_TIMEOUT_MS = 15_000;

interface GeminiGenerateOptions {
  prompt: string;
  temperature?: number;
  jsonMode?: boolean;
  maxOutputTokens?: number;
}

interface GeminiResponse {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  error?: { message?: string; status?: string };
}

export async function generateGeminiText(options: GeminiGenerateOptions): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY manquant dans les variables d’environnement Vercel.');
  }

  const configuredModel = process.env.GEMINI_MODEL?.trim();
  const modelsToTry = configuredModel
    ? [configuredModel, ...DEFAULT_GEMINI_MODELS.filter((m) => m !== configuredModel)]
    : DEFAULT_GEMINI_MODELS;

  let lastError = 'Gemini API indisponible.';

  for (const model of modelsToTry) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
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
            generationConfig: {
              temperature: options.temperature ?? 0.4,
              maxOutputTokens: options.maxOutputTokens ?? 600,
              ...(options.jsonMode ? { responseMimeType: 'application/json' } : {}),
            },
          }),
        }
      );

      const data = (await res.json().catch(() => ({}))) as GeminiResponse;

      if (res.ok) {
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (!text) {
          throw new Error('Réponse Gemini vide.');
        }
        return text;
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
