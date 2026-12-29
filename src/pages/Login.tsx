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
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-ivory px-4 dark:bg-[#0B1220]">
      <button
        type="button"
        onClick={onToggleTheme}
        aria-label="Changer de thème"
        className="absolute right-5 top-5 rounded-xl border border-sand bg-white p-2 text-slate-600 transition hover:border-champagne hover:text-navy dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
      >
        {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>

      <div className="w-full max-w-md rounded-3xl border border-sand bg-white p-8 shadow-card dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-navy text-champagne-light shadow-sm">
            <Lock className="h-5 w-5" />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-champagne">
            Accès privé
          </p>
          <h1 className="mt-1.5 font-serif text-2xl font-semibold text-navy dark:text-white">
            Bleu Provence
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Command Center · Marketing & Infrastructure
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="dashboard-password"
              className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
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
              className="w-full rounded-xl border border-sand bg-ivory/60 px-4 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-navy focus:bg-white focus:ring-2 focus:ring-navy/10 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:border-champagne"
            />
          </div>

          {(localError || error) && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300">
              {localError ?? error}
            </div>
          )}

          <button
            type="submit"
            disabled={isLoggingIn}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-medium text-white transition hover:bg-navy-light disabled:opacity-60 dark:bg-champagne dark:text-slate-950 dark:hover:bg-champagne-light"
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

        <p className="mt-6 text-center text-[11px] text-slate-400 dark:text-slate-500">
          bleuprovencenaples.com · Naples, FL · Session sécurisée 7 jours
        </p>
      </div>
    </div>
  );
}
