import type { ReactNode } from 'react';

type BadgeVariant = 'emerald' | 'amber' | 'rose' | 'navy' | 'neutral' | 'champagne';

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  emerald:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60',
  amber:
    'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
  rose: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60',
  navy: 'bg-navy/10 text-navy border-navy/20 dark:bg-navy-light/30 dark:text-sky-200 dark:border-navy-light/50',
  champagne:
    'bg-champagne-soft text-[#7C632E] border-champagne/40 dark:bg-amber-950/30 dark:text-champagne-light dark:border-champagne/40',
  neutral:
    'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

interface BadgeProps {
  variant?: BadgeVariant;
  children: ReactNode;
  className?: string;
}

export function Badge({ variant = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
