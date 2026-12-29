import type { ReactNode } from 'react';

type BadgeVariant = 'emerald' | 'amber' | 'rose' | 'navy' | 'neutral' | 'champagne';

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  emerald:
    'bg-emerald-50 text-emerald-800 border-emerald-300/80 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-700/70',
  amber:
    'bg-amber-50 text-amber-900 border-amber-300/80 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700/70',
  rose: 'bg-rose-50 text-rose-800 border-rose-300/80 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-700/70',
  navy: 'bg-navy/10 text-navy border-navy/25 dark:bg-navy-light/40 dark:text-sky-100 dark:border-sky-400/35',
  champagne:
    'bg-champagne-soft text-champagne-dark border-champagne/55 dark:bg-champagne/20 dark:text-champagne-light dark:border-champagne/45',
  neutral:
    'bg-ivory-surface text-slate-700 border-sand dark:bg-midnight-elevated dark:text-slate-200 dark:border-midnight-border-strong',
};

interface BadgeProps {
  variant?: BadgeVariant;
  children: ReactNode;
  className?: string;
}

export function Badge({ variant = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
