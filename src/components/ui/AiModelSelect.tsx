import { useId } from 'react';
import { Sparkles } from 'lucide-react';
import { GEMINI_FREE_TIER_MODELS } from '../../lib/aiModels';
import type { GeminiModelId } from '../../lib/types';

interface AiModelSelectProps {
  value: GeminiModelId;
  onChange: (model: GeminiModelId) => void;
  name: string;
  label?: string;
  compact?: boolean;
  disabled?: boolean;
}

export function AiModelSelect({
  value,
  onChange,
  name,
  label = 'Modèle IA',
  compact = false,
  disabled = false,
}: AiModelSelectProps) {
  const selectId = useId();
  const active =
    GEMINI_FREE_TIER_MODELS.find((option) => option.id === value) ??
    GEMINI_FREE_TIER_MODELS[0];

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <label
        htmlFor={selectId}
        className={
          compact
            ? 'sr-only'
            : 'inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400'
        }
      >
        <Sparkles className="h-3 w-3 text-champagne-dark dark:text-champagne-light" />
        {label}
      </label>
      <select
        id={selectId}
        name={name}
        value={value}
        disabled={disabled}
        title={`${label} (Free Tier) — ${active.hint}`}
        onChange={(e) => onChange(e.target.value as GeminiModelId)}
        className="bp-model-select max-w-[230px] cursor-pointer rounded-lg border border-sand bg-white px-2.5 py-1 text-[11px] font-semibold text-navy transition hover:border-champagne focus:border-navy focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-100 dark:hover:border-champagne/60 dark:focus:border-champagne"
      >
        {GEMINI_FREE_TIER_MODELS.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
