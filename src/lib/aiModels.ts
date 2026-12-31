import { useCallback, useEffect, useState } from 'react';
import type { GeminiModelId } from './types';

export type GeminiModelGroup = 'auto' | 'free-gemini' | 'free-gemma' | 'paid';

export interface GeminiModelOption {
  id: GeminiModelId;
  label: string;
  shortLabel: string;
  hint: string;
  group: GeminiModelGroup;
}

export const GEMINI_FREE_TIER_MODELS: GeminiModelOption[] = [
  {
    id: 'auto',
    label: 'Auto (défaut serveur)',
    shortLabel: 'Auto',
    hint: 'Suit GEMINI_MODEL ou les alias Flash gratuits par défaut',
    group: 'auto',
  },
  {
    id: 'gemini-helium',
    label: 'Gemini Helium — Qualité max',
    shortLabel: 'Gemini Helium',
    hint: 'Plus récent · meilleur style éditorial en Free Tier',
    group: 'free-gemini',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen — Équilibré',
    shortLabel: 'Gemini 4 Hydrogen',
    hint: 'Nuancé et fiable pour avis délicats et posts',
    group: 'free-gemini',
  },
  {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash — Structuré',
    shortLabel: 'Gemini 3.8 Flash',
    hint: 'Rapide et rigoureux sur les formats marketing',
    group: 'free-gemini',
  },
  {
    id: 'gemini-3.6-flash',
    label: 'Gemini 3.6 Flash — Polyvalent',
    shortLabel: 'Gemini 3.6 Flash',
    hint: 'Flash stable avec quota séparé de 3.8 Flash',
    group: 'free-gemini',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite — Rapide',
    shortLabel: 'Gemini 3.5 Flash-Lite',
    hint: 'Ultra-rapide · quotas Free Tier les plus élevés',
    group: 'free-gemini',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash-Lite — Haut volume',
    shortLabel: 'Gemini 3.1 Flash-Lite',
    hint: 'Second modèle Flash-Lite gratuit à quota élevé',
    group: 'free-gemini',
  },
  {
    id: 'gemini-3-flash-preview',
    label: 'Gemini 3 Flash Preview — Secours',
    shortLabel: 'Gemini 3 Flash Preview',
    hint: 'Flash Preview gratuit avec bucket de quota séparé',
    group: 'free-gemini',
  },
  {
    id: 'gemini-flash-latest',
    label: 'Flash Latest (alias Google)',
    shortLabel: 'Flash Latest',
    hint: 'Alias automatique vers le dernier Flash gratuit',
    group: 'free-gemini',
  },
  {
    id: 'gemini-flash-lite-latest',
    label: 'Flash-Lite Latest (alias Google)',
    shortLabel: 'Flash-Lite Latest',
    hint: 'Alias automatique vers le dernier Flash-Lite gratuit',
    group: 'free-gemini',
  },
  {
    id: 'gemma-4-31b-it',
    label: 'Gemma 4 31B — Open Model (Rédaction)',
    shortLabel: 'Gemma 4 31B',
    hint: 'Modèle ouvert Google 31B · quota Free Tier indépendant',
    group: 'free-gemma',
  },
  {
    id: 'gemma-4-26b-a4b-it',
    label: 'Gemma 4 26B MoE — Open Rapide',
    shortLabel: 'Gemma 4 26B MoE',
    hint: 'Modèle ouvert MoE rapide · quota Free Tier indépendant',
    group: 'free-gemma',
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon — Flagship (Paid)',
    shortLabel: 'Gemini 4 Carbon',
    hint: 'Modèle le plus avancé · nécessite facturation AI Studio (Tier 1+)',
    group: 'paid',
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon — Frontière (Paid)',
    shortLabel: 'Gemini 4 Neon',
    hint: 'Intelligence frontière rapide · nécessite facturation AI Studio (Tier 1+)',
    group: 'paid',
  },
  {
    id: 'gemini-4-argon',
    label: 'Gemini 4 Argon — Efficient (Paid)',
    shortLabel: 'Gemini 4 Argon',
    hint: 'Frontière rapide et optimisé · nécessite facturation AI Studio (Tier 1+)',
    group: 'paid',
  },
  {
    id: 'gemini-3.1-pro-preview',
    label: 'Gemini 3.1 Pro Preview (Paid)',
    shortLabel: 'Gemini 3.1 Pro',
    hint: 'Modèle Pro 3.1 · nécessite facturation AI Studio (Tier 1+)',
    group: 'paid',
  },
];

const VALID_IDS = new Set<string>(GEMINI_FREE_TIER_MODELS.map((m) => m.id));

export function getGeminiModelLabel(modelId?: string): string {
  if (!modelId) return 'Gemini';
  if (modelId === 'perplexity/sonar') return 'Perplexity Sonar';
  const match = GEMINI_FREE_TIER_MODELS.find((m) => m.id === modelId);
  return match ? match.shortLabel : modelId;
}

function readStoredModel(storageKey: string): GeminiModelId {
  try {
    const stored = window.localStorage.getItem(storageKey);
    if (stored && VALID_IDS.has(stored)) {
      return stored as GeminiModelId;
    }
  } catch {
    // Ignore storage access errors (private browsing, SSR, etc.)
  }
  return 'auto';
}

export function useCardAiModel(storageKey: string) {
  const [model, setModelState] = useState<GeminiModelId>(() => readStoredModel(storageKey));

  const setModel = useCallback(
    (next: GeminiModelId) => {
      const safe = VALID_IDS.has(next) ? next : 'auto';
      setModelState(safe);
      try {
        window.localStorage.setItem(storageKey, safe);
      } catch {
        // Ignore storage errors
      }
      window.dispatchEvent(
        new CustomEvent('bp:ai-model-change', { detail: { key: storageKey, value: safe } })
      );
    },
    [storageKey]
  );

  // Keep multiple mounted instances of the same card (e.g. Morning vs Marketing) in sync
  useEffect(() => {
    const handleSync = (event: Event) => {
      const custom = event as CustomEvent<{ key: string; value: GeminiModelId }>;
      if (custom.detail?.key === storageKey && VALID_IDS.has(custom.detail.value)) {
        setModelState(custom.detail.value);
      }
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === storageKey && event.newValue && VALID_IDS.has(event.newValue)) {
        setModelState(event.newValue as GeminiModelId);
      }
    };
    window.addEventListener('bp:ai-model-change', handleSync);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('bp:ai-model-change', handleSync);
      window.removeEventListener('storage', handleStorage);
    };
  }, [storageKey]);

  const activeOption =
    GEMINI_FREE_TIER_MODELS.find((m) => m.id === model) ?? GEMINI_FREE_TIER_MODELS[0];

  return { model, setModel, activeOption };
}
