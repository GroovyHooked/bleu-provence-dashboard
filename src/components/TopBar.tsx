import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Clock,
  LogOut,
  Moon,
  RefreshCw,
  Sun,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { useDualClock } from '../hooks/useDualClock';
import type { DashboardTab, HealthEndpoint, PriorityAlert } from '../lib/types';

interface TopBarProps {
  endpoints: HealthEndpoint[];
  alerts: PriorityAlert[];
  isRefreshing: boolean;
  onRefresh: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onLogout: () => void;
  onNavigateTab: (tab: DashboardTab) => void;
}

export function TopBar({
  endpoints,
  alerts,
  isRefreshing,
  onRefresh,
  theme,
  onToggleTheme,
  onLogout,
  onNavigateTab,
}: TopBarProps) {
  const { cannesTime, naplesTime, isServiceOpen, serviceHoursLabel } = useDualClock();
  const [alertsOpen, setAlertsOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setAlertsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const criticalCount = alerts.filter((a) => a.severity === 'critical').length;

  return (
    <header className="sticky top-0 z-30 border-b border-sand bg-white/95 shadow-sm backdrop-blur-md dark:border-midnight-border dark:bg-midnight-card/95">
      <div className="h-[3px] w-full bg-gradient-to-r from-navy via-champagne to-navy dark:from-navy-light dark:via-champagne dark:to-navy-light" />
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy font-serif text-sm font-semibold text-champagne-light ring-1 ring-champagne/40 shadow-sm">
            BP
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-navy dark:text-white">
              Bleu Provence · Command Center
            </h1>
            <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              Naples, FL · Pilotage exécutif
            </p>
          </div>
        </div>

        {/* Dual clock + dinner service badge */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-2 rounded-full border border-sand bg-ivory-surface px-3 py-1 shadow-xs dark:border-midnight-border-strong dark:bg-midnight-elevated">
            <Clock className="h-3.5 w-3.5 text-champagne-dark dark:text-champagne-light" />
            <span className="tabular-nums font-semibold text-navy dark:text-slate-100">
              Cannes {cannesTime}
            </span>
            <span className="text-sand-strong dark:text-slate-500">|</span>
            <span className="tabular-nums font-semibold text-navy dark:text-slate-100">
              Naples {naplesTime}
            </span>
          </div>

          <span
            title={`Horaires du service (Naples) : ${serviceHoursLabel}`}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${
              isServiceOpen
                ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/70 dark:text-amber-200'
                : 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700/70 dark:bg-emerald-950/70 dark:text-emerald-200'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isServiceOpen ? 'animate-pulse bg-amber-500' : 'bg-emerald-500'
              }`}
            />
            {isServiceOpen
              ? 'Service en cours · Éviter tout déploiement'
              : 'Restaurant fermé · Déploiement OK'}
          </span>
        </div>

        {/* Uptime pills + Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden items-center gap-1.5 xl:flex">
            {endpoints.map((ep) => (
              <a
                key={ep.id}
                href={ep.url}
                target="_blank"
                rel="noreferrer"
                title={`${ep.url} — ${ep.ok ? 'En ligne' : ep.error ?? 'Hors ligne'} (${ep.latencyMs} ms)`}
                className="inline-flex items-center gap-1.5 rounded-full border border-sand bg-ivory-surface px-2.5 py-1 text-[11px] font-medium text-navy transition hover:border-champagne hover:bg-white dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-100 dark:hover:border-champagne/60"
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    ep.ok ? 'bg-emerald-500' : 'bg-rose-500'
                  }`}
                />
                <span>{ep.label}</span>
                <span className="tabular-nums text-[10px] font-medium text-slate-600 dark:text-slate-300">
                  {ep.latencyMs}ms
                </span>
              </a>
            ))}
          </div>

          {/* Alerts Popover */}
          <div className="relative" ref={popoverRef}>
            <button
              type="button"
              onClick={() => setAlertsOpen((o) => !o)}
              aria-label="Alertes prioritaires"
              className={`relative inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                criticalCount > 0
                  ? 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:border-rose-700/70 dark:bg-rose-950/70 dark:text-rose-200'
                  : 'border-sand bg-white text-navy hover:border-champagne hover:bg-ivory-surface dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-100 dark:hover:border-champagne/60'
              }`}
            >
              <Bell className="h-3.5 w-3.5" />
              <span className="tabular-nums">{alerts.length}</span>
            </button>

            {alertsOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-sand-strong bg-white p-3.5 shadow-xl dark:border-midnight-border-strong dark:bg-midnight-card">
                <div className="mb-2.5 flex items-center justify-between border-b border-sand-subtle px-1 pb-2 dark:border-midnight-border">
                  <span className="text-xs font-semibold text-navy dark:text-white">
                    Alertes prioritaires
                  </span>
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    {alerts.length === 0 ? 'RAS' : `${alerts.length} active(s)`}
                  </span>
                </div>
                {alerts.length === 0 ? (
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>Tous les systèmes critiques sont au vert.</span>
                  </div>
                ) : (
                  <ul className="max-h-72 space-y-1.5 overflow-y-auto">
                    {alerts.map((alert) => (
                      <li key={alert.id}>
                        <button
                          type="button"
                          onClick={() => {
                            onNavigateTab(alert.tab);
                            setAlertsOpen(false);
                          }}
                          className="flex w-full items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/80 px-3 py-2 text-left transition hover:bg-rose-100/70 dark:border-rose-800/60 dark:bg-rose-950/40 dark:hover:bg-rose-950/70"
                        >
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 dark:text-white">
                              {alert.title}
                            </p>
                            <p className="text-[11px] text-slate-700 dark:text-slate-300">
                              {alert.detail}
                            </p>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            title="Actualiser toutes les données"
            className="inline-flex items-center gap-1.5 rounded-xl border border-sand bg-white px-2.5 py-1.5 text-xs font-semibold text-navy transition hover:border-champagne hover:bg-ivory-surface disabled:opacity-60 dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-100 dark:hover:border-champagne/60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Actualiser</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Changer de thème"
            className="rounded-xl border border-sand bg-white p-1.5 text-navy transition hover:border-champagne hover:bg-ivory-surface dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-champagne-light dark:hover:border-champagne/60"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={onLogout}
            title="Se déconnecter"
            aria-label="Se déconnecter"
            className="rounded-xl border border-sand bg-white p-1.5 text-slate-700 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-200 dark:hover:border-rose-700 dark:hover:bg-rose-950/50 dark:hover:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
}
