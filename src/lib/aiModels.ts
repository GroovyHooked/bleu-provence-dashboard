import { useCallback, useEffect, useState } from 'react';
import type { GeminiModelId } from './types';

export interface GeminiModelOption {
  id: GeminiModelId;
  label: string;
  shortLabel: string;
  hint: string;
}

export const GEMINI_FREE_TIER_MODELS: GeminiModelOption[] = [
  {
    id: 'auto',
    label: 'Auto (défaut serveur)',
    shortLabel: 'Auto',
    hint: 'Suit GEMINI_MODEL ou les alias Flash gratuits par défaut',
  },
  {
    id: 'gemini-helium',
    label: 'Gemini Helium — Qualité max',
    shortLabel: 'Gemini Helium',
    hint: 'Plus récent · meilleur style éditorial en Free Tier',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen — Équilibré',
    shortLabel: 'Gemini 4 Hydrogen',
    hint: 'Nuancé et fiable pour avis délicats et posts',
  },
  {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash — Structuré',
    shortLabel: 'Gemini 3.8 Flash',
    hint: 'Rapide et rigoureux sur les formats marketing',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite — Rapide',
    shortLabel: 'Gemini 3.5 Flash-Lite',
    hint: 'Ultra-rapide · quotas Free Tier les plus élevés',
  },
  {
    id: 'gemini-flash-latest',
    label: 'Flash Latest (alias Google)',
    shortLabel: 'Flash Latest',
    hint: 'Alias automatique vers le dernier Flash gratuit',
  },
  {
    id: 'gemini-flash-lite-latest',
    label: 'Flash-Lite Latest (alias Google)',
    shortLabel: 'Flash-Lite Latest',
    hint: 'Alias automatique vers le dernier Flash-Lite gratuit',
  },
];

const VALID_IDS = new Set<string>(GEMINI_FREE_TIER_MODELS.map((m) => m.id));

export function getGeminiModelLabel(modelId?: string): string {
  if (!modelId) return 'Gemini';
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
