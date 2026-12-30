import type { ReactNode } from 'react';

interface CardProps {
  title?: string;
  subtitle?: string;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Card({ title, subtitle, icon, action, children, className = '' }: CardProps) {
  return (
    <section
      className={`rounded-2xl border border-sand bg-white p-5 shadow-card transition-all duration-200 hover:border-sand-strong hover:shadow-card-hover dark:border-midnight-border dark:bg-midnight-card dark:shadow-card-dark dark:hover:border-midnight-border-strong dark:hover:shadow-card-dark-hover ${className}`}
    >
      {(title || action) && (
        <header className="mb-4 flex flex-col gap-3 border-b border-sand-subtle pb-3.5 sm:flex-row sm:items-start sm:justify-between dark:border-midnight-border/80">
          <div className="flex min-w-0 items-start gap-3">
            {icon && (
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-champagne/35 bg-champagne-soft text-navy shadow-sm dark:border-champagne/30 dark:bg-midnight-elevated dark:text-champagne-light">
                {icon}
              </div>
            )}
            <div className="min-w-0">
              {title && (
                <h2 className="text-[15px] font-semibold tracking-tight text-navy dark:text-white">
                  {title}
                </h2>
              )}
              {subtitle && (
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{subtitle}</p>
              )}
            </div>
          </div>
          {action && <div className="sm:shrink-0">{action}</div>}
        </header>
      )}
      {children}
    </section>
  );
}
