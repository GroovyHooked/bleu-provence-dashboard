import crypto from 'node:crypto';
import * as cheerio from 'cheerio';
import { recordAiUsage } from './ai-usage.js';
import { generateGeminiText } from './gemini.js';
import type { PressArticle, PressSentiment } from './types.js';

export const PRESS_CACHE_KEY = 'bp:press:items';
export const PRESS_SUMMARY_CACHE_KEY = 'bp:press:summary';

const RSS_QUERIES = [
  '"Bleu Provence" Naples',
  '"Bleu Provence" "Wine Spectator"',
  '"Gaspard Toulouppe" OR "Cariot" "Bleu Provence"',
];

function articleIdFromUrl(url: string): string {
  return crypto.createHash('sha1').update(url).digest('hex').slice(0, 12);
}

function stripHtml(input: string): string {
  return input.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

async function fetchRssQuery(query: string): Promise<PressArticle[]> {
  const encoded = encodeURIComponent(query);
  const rssUrl = `https://news.google.com/rss/search?q=${encoded}&hl=en-US&gl=US&ceid=US:en`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(rssUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'BleuProvenceCommandCenter/1.0 (+PressWatch)',
        Accept: 'application/rss+xml, application/xml, text/xml',
      },
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const $ = cheerio.load(xml, { xmlMode: true });
    const items: PressArticle[] = [];

    $('item').each((_, el) => {
      const node = $(el);
      const rawTitle = node.find('title').first().text().trim();
      const link = node.find('link').first().text().trim();
      const pubDate = node.find('pubDate').first().text().trim();
      const source = node.find('source').first().text().trim() || 'Google News';
      const rawDesc = node.find('description').first().text().trim();

      if (!rawTitle || !link) return;

      const parsedDate = pubDate ? new Date(pubDate) : new Date();
      const isoDate = Number.isNaN(parsedDate.getTime())
        ? new Date().toISOString()
        : parsedDate.toISOString();

      items.push({
        id: articleIdFromUrl(link),
        title: rawTitle.replace(/\s*-\s*[^-]+$/, '').trim() || rawTitle,
        url: link,
        source,
        publishedAt: isoDate,
        query,
        bookmarked: false,
        summary: rawDesc ? stripHtml(rawDesc).slice(0, 180) : undefined,
      });
    });

    return items;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

interface AiEnrichmentResult {
  aiSummary?: string;
  sentiments: Record<string, PressSentiment>;
}

function parseEnrichmentJson(
  content: string,
  sampleArticles: PressArticle[]
): AiEnrichmentResult {
  const jsonMatch = content.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return { sentiments: {} };

  const parsed = JSON.parse(jsonMatch[0]) as {
    summary?: string;
    sentiments?: string[];
  };

  const sentiments: Record<string, PressSentiment> = {};
  if (Array.isArray(parsed.sentiments)) {
    sampleArticles.forEach((article, idx) => {
      const val = parsed.sentiments?.[idx];
      if (val === 'positif' || val === 'neutre' || val === 'négatif') {
        sentiments[article.id] = val;
      }
    });
  }

  return {
    aiSummary: typeof parsed.summary === 'string' ? parsed.summary : undefined,
    sentiments,
  };
}

async function enrichWithAi(articles: PressArticle[]): Promise<AiEnrichmentResult> {
  const geminiKey = process.env.GEMINI_API_KEY;
  const perplexityKey = process.env.PERPLEXITY_API_KEY;
  if ((!geminiKey && !perplexityKey) || articles.length === 0) {
    return { sentiments: {} };
  }

  const sampleArticles = articles.slice(0, 8);
  const sample = sampleArticles.map((a, i) => `${i + 1}. [${a.source}] ${a.title}`);
  const prompt = [
    'Tu es un assistant RP pour le restaurant gastronomique Bleu Provence (Naples, FL).',
    'À partir des titres de presse suivants, réponds UNIQUEMENT en JSON strict avec les clés :',
    '- "summary": un résumé exécutif de 2 phrases en français (sans aucun tiret cadratin / em dash « — » ; utilise des virgules, deux-points ou phrases distinctes à la place).',
    '- "sentiments": un tableau de même longueur avec "positif", "neutre" ou "négatif" pour chaque titre.',
    'Titres :',
    ...sample,
  ].join('\n');

  if (geminiKey) {
    try {
      const content = await generateGeminiText({
        prompt,
        temperature: 0.2,
        jsonMode: true,
        feature: 'press-watch',
      });
      return parseEnrichmentJson(content, sampleArticles);
    } catch {
      // Fall through to Perplexity if configured
    }
  }

  if (perplexityKey) {
    const startedAt = Date.now();
    try {
      const res = await fetch('https://api.perplexity.ai/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${perplexityKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'sonar',
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.2,
        }),
      });
      const latencyMs = Date.now() - startedAt;

      if (!res.ok) {
        await recordAiUsage({
          model: 'perplexity/sonar',
          feature: 'press-watch',
          status: res.status === 429 ? 'rate_limited' : 'error',
          latencyMs,
          error: `Perplexity API HTTP ${res.status}`,
        });
        return { sentiments: {} };
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      };
      await recordAiUsage({
        model: 'perplexity/sonar',
        feature: 'press-watch',
        status: 'ok',
        promptTokens: data.usage?.prompt_tokens,
        candidatesTokens: data.usage?.completion_tokens,
        totalTokens: data.usage?.total_tokens,
        latencyMs,
      });
      const content = data.choices?.[0]?.message?.content ?? '';
      return parseEnrichmentJson(content, sampleArticles);
    } catch (err) {
      await recordAiUsage({
        model: 'perplexity/sonar',
        feature: 'press-watch',
        status: 'error',
        latencyMs: Date.now() - startedAt,
        error: err instanceof Error ? err.message : 'Erreur réseau Perplexity',
      });
      return { sentiments: {} };
    }
  }

  return { sentiments: {} };
}

export async function runPressWatch(existingArticles: PressArticle[] = []): Promise<{
  articles: PressArticle[];
  aiSummary?: string;
}> {
  const existingBookmarks = new Set(
    existingArticles.filter((a) => a.bookmarked).map((a) => a.url)
  );
  const existingSentiment = new Map(
    existingArticles.filter((a) => a.sentiment).map((a) => [a.id, a.sentiment!])
  );

  const batches = await Promise.all(RSS_QUERIES.map((q) => fetchRssQuery(q)));
  const flat = batches.flat();

  const seenUrls = new Set<string>();
  const deduped: PressArticle[] = [];

  for (const item of flat) {
    const normalizedUrl = item.url.trim();
    if (seenUrls.has(normalizedUrl)) continue;
    seenUrls.add(normalizedUrl);
    deduped.push({
      ...item,
      bookmarked: existingBookmarks.has(normalizedUrl),
      sentiment: existingSentiment.get(item.id),
    });
  }

  deduped.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
  const top = deduped.slice(0, 30);

  const enrichment = await enrichWithAi(top);
  const finalArticles = top.map((a) => ({
    ...a,
    sentiment: enrichment.sentiments[a.id] ?? a.sentiment,
  }));

  return {
    articles: finalArticles,
    aiSummary: enrichment.aiSummary,
  };
}
