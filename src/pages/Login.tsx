import { useState, type FormEvent } from 'react';
import { Lock, Moon, Sun, Loader2 } from 'lucide-react';

interface LoginProps {
  onLogin: (password: string) => Promise<unknown>;
  isLoggingIn: boolean;
  error: string | null;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export function Login({ onLogin, isLoggingIn, error, theme, onToggleTheme }: LoginProps) {
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!password.trim()) {
      setLocalError('Veuillez saisir votre mot de passe.');
      return;
    }
    try {
      await onLogin(password);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Accès refusé.');
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-ivory px-4 dark:bg-midnight-canvas">
      <button
        type="button"
        onClick={onToggleTheme}
        aria-label="Changer de thème"
        className="absolute right-5 top-5 rounded-xl border border-sand bg-white p-2 text-navy shadow-sm transition hover:border-champagne hover:bg-ivory-surface dark:border-midnight-border-strong dark:bg-midnight-card dark:text-champagne-light"
      >
        {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>

      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-sand-strong bg-white shadow-card-hover dark:border-midnight-border-strong dark:bg-midnight-card dark:shadow-card-dark-hover">
        <div className="h-1 w-full bg-gradient-to-r from-navy via-champagne to-navy dark:from-navy-light dark:via-champagne dark:to-navy-light" />
        <div className="p-8">
          <div className="mb-8 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-navy text-champagne-light ring-1 ring-champagne/40 shadow-sm">
              <Lock className="h-5 w-5" />
            </div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-champagne-dark dark:text-champagne-light">
              Accès privé
            </p>
            <h1 className="mt-1.5 font-serif text-2xl font-semibold text-navy dark:text-white">
              Bleu Provence
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Command Center · Marketing & Infrastructure
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="dashboard-password"
                className="mb-1.5 block text-xs font-semibold text-navy dark:text-slate-200"
              >
                Mot de passe
              </label>
              <input
                id="dashboard-password"
                type="password"
                autoComplete="current-password"
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full rounded-xl border border-sand-strong bg-ivory-surface px-4 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-500 focus:border-navy focus:bg-white focus:ring-2 focus:ring-navy/15 dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-white dark:placeholder:text-slate-400 dark:focus:border-champagne dark:focus:ring-champagne/20"
              />
            </div>

            {(localError || error) && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-700/70 dark:bg-rose-950/60 dark:text-rose-200">
                {localError ?? error}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoggingIn}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-navy-light disabled:opacity-60 dark:bg-champagne dark:text-midnight-canvas dark:hover:bg-champagne-light"
            >
              {isLoggingIn ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Vérification...
                </>
              ) : (
                'Accéder au tableau de bord'
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-[11px] font-medium text-slate-600 dark:text-slate-400">
            bleuprovencenaples.com · Naples, FL · Session sécurisée 7 jours
          </p>
        </div>
      </div>
    </div>
  );
}
