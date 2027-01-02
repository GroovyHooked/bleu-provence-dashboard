import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Gauge, LayoutDashboard, Mail, Megaphone, Server, Wine } from 'lucide-react';
import { TopBar } from '../components/TopBar';
import { GscCard } from '../components/marketing/GscCard';
import { PressWatchCard } from '../components/marketing/PressWatchCard';
import { ShopifyCard } from '../components/marketing/ShopifyCard';
import { QuickLinksCard } from '../components/marketing/QuickLinksCard';
import { ReviewsCard } from '../components/marketing/ReviewsCard';
import { ConstantContactCard } from '../components/marketing/ConstantContactCard';
import { ConstantContactTab } from '../components/marketing/ConstantContactTab';
import { SeoTechCard } from '../components/dev/SeoTechCard';
import { GithubVercelCard } from '../components/dev/GithubVercelCard';
import { WebVitalsCard } from '../components/dev/WebVitalsCard';
import { UptimeCard } from '../components/dev/UptimeCard';
import { AiQuotasTab } from '../components/ai/AiQuotasTab';
import { ShopifyTab } from '../components/shopify/ShopifyTab';
import {
  useAiQuotas,
  useConstantContact,
  useDisconnectConstantContact,
  useGithubVercel,
  useGsc,
  useHealth,
  usePressWatch,
  useRefreshAiCatalog,
  useRefreshConstantContact,
  useRefreshPress,
  useResetAiUsageToday,
  useReviews,
  useRunSeoTechScan,
  useSeoTech,
  useShopify,
  useTogglePressBookmark,
  useUpdateAiQuotaConfig,
} from '../hooks/useDashboardData';
import type {
  DashboardTab,
  GbpReviewFilter,
  GbpReviewSort,
  GscCompareMode,
  GscPeriodDays,
  PriorityAlert,
} from '../lib/types';

interface DashboardProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onLogout: () => void;
}

const TABS: Array<{ id: DashboardTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'morning', label: 'Vue Matinale', icon: LayoutDashboard },
  { id: 'marketing', label: 'Marketing & SEO', icon: Megaphone },
  { id: 'constant-contact', label: 'Constant Contact', icon: Mail },
  { id: 'shopify', label: 'Shopify · Fine Wines', icon: Wine },
  { id: 'dev', label: 'Dev & Infra', icon: Server },
  { id: 'ai', label: 'Quotas IA', icon: Gauge },
];

export function Dashboard({ theme, onToggleTheme, onLogout }: DashboardProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>('morning');
  const [gscCompareMode, setGscCompareMode] = useState<GscCompareMode>('prev');
  const [gscPeriodDays, setGscPeriodDays] = useState<GscPeriodDays>(28);
  const [reviewSort, setReviewSort] = useState<GbpReviewSort>('recent');
  const [reviewFilter, setReviewFilter] = useState<GbpReviewFilter>('all');
  const queryClient = useQueryClient();

  const health = useHealth(true);
  const seoTech = useSeoTech(true);
  const runSeoScan = useRunSeoTechScan();
  const githubVercel = useGithubVercel(true);
  const press = usePressWatch(true);
  const refreshPress = useRefreshPress();
  const toggleBookmark = useTogglePressBookmark();
  const gsc = useGsc(true, gscCompareMode, gscPeriodDays);
  const reviews = useReviews(true, reviewSort, reviewFilter);
  const shopify = useShopify(true);
  const constantContact = useConstantContact(true);
  const refreshConstantContact = useRefreshConstantContact();
  const disconnectConstantContact = useDisconnectConstantContact();
  const aiQuotas = useAiQuotas(true);
  const refreshAiCatalog = useRefreshAiCatalog();
  const updateAiQuotaConfig = useUpdateAiQuotaConfig();
  const resetAiUsageToday = useResetAiUsageToday();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ccStatus = params.get('cc');
    if (!ccStatus) return;
    setActiveTab('constant-contact');
    if (ccStatus === 'connected') {
      void queryClient.invalidateQueries({ queryKey: ['constant-contact'] });
    }
    params.delete('cc');
    params.delete('reason');
    const cleanSearch = params.toString();
    const cleanUrl = `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);
  }, [queryClient]);

  const isRefreshing =
    health.isFetching ||
    seoTech.isFetching ||
    githubVercel.isFetching ||
    press.isFetching ||
    gsc.isFetching ||
    reviews.isFetching ||
    shopify.isFetching ||
    constantContact.isFetching ||
    aiQuotas.isFetching;

  const handleGlobalRefresh = () => {
    void queryClient.invalidateQueries({
      predicate: (query) => query.queryKey[0] !== 'auth',
    });
  };

  const alerts = useMemo<PriorityAlert[]>(() => {
    const list: PriorityAlert[] = [];

    // 1. Endpoints down
    for (const ep of health.data?.endpoints ?? []) {
      if (!ep.ok) {
        list.push({
          id: `health-${ep.id}`,
          severity: 'critical',
          title: `Endpoint indisponible : ${ep.label}`,
          detail: `${ep.error ?? 'Hors ligne'} (${ep.latencyMs} ms)`,
          tab: 'dev',
        });
      }
    }

    // 2. Failed Vercel Production build
    const prod = githubVercel.data?.productionDeployment;
    if (prod && (prod.state.toUpperCase() === 'ERROR' || prod.state.toUpperCase() === 'CANCELED')) {
      list.push({
        id: 'vercel-prod-error',
        severity: 'critical',
        title: 'Build Vercel Production en échec',
        detail: `${prod.branch} — ${prod.commitMessage}`,
        tab: 'dev',
      });
    }

    // 3. SSG / CSR regressions
    for (const route of seoTech.data?.routes ?? []) {
      if (!route.ssgOk) {
        list.push({
          id: `ssg-${route.path}`,
          severity: 'critical',
          title: `Alerte SSG/CSR sur ${route.path}`,
          detail: route.issues[0] ?? 'HTML brut incomplet ou Loading... détecté',
          tab: 'dev',
        });
      }
    }

    // 4. robots.txt / sitemap.xml non-200
    if (seoTech.data && !seoTech.data.robots.ok) {
      list.push({
        id: 'seo-robots',
        severity: 'critical',
        title: '/robots.txt en erreur',
        detail: `HTTP ${seoTech.data.robots.status ?? 'ERR'} — content-type invalide ou inaccessible`,
        tab: 'dev',
      });
    }
    if (seoTech.data && !seoTech.data.sitemap.ok) {
      list.push({
        id: 'seo-sitemap',
        severity: 'critical',
        title: '/sitemap.xml en erreur',
        detail: `HTTP ${seoTech.data.sitemap.status ?? 'ERR'} — inaccessible ou XML invalide`,
        tab: 'dev',
      });
    }

    // 5. Low-rating Google Business Profile reviews (≤ 3★)
    if (reviews.data?.configured && reviews.data.lowRatingCount > 0) {
      list.push({
        id: 'gbp-low-reviews',
        severity: 'warning',
        title: `${reviews.data.lowRatingCount} avis Google ≤ 3★ à traiter`,
        detail: 'Un brouillon de réponse IA est disponible dans Marketing & SEO.',
        tab: 'marketing',
      });
    }

    // 6. AI model quota alerts (HTTP 429 or >= 85% daily RPD)
    for (const model of aiQuotas.data?.models ?? []) {
      if (model.usedToday.rateLimited > 0) {
        list.push({
          id: `ai-429-${model.id}`,
          severity: 'warning',
          title: `Quota IA atteint : ${model.shortLabel}`,
          detail: `${model.usedToday.rateLimited} erreur(s) 429 aujourd’hui — basculez vers un autre modèle dans Quotas IA.`,
          tab: 'ai',
        });
      } else if (model.rpdPct !== null && model.rpdPct >= 85) {
        list.push({
          id: `ai-rpd-${model.id}`,
          severity: 'warning',
          title: `Quota journalier élevé : ${model.shortLabel} (${model.rpdPct}%)`,
          detail: `${model.usedToday.requests} / ${model.limits.rpd} requêtes utilisées aujourd’hui.`,
          tab: 'ai',
        });
      }
    }

    return list;
  }, [health.data, githubVercel.data, seoTech.data, reviews.data, aiQuotas.data]);

  return (
    <div className="min-h-screen bg-ivory dark:bg-midnight-canvas">
      <TopBar
        endpoints={health.data?.endpoints ?? []}
        alerts={alerts}
        isRefreshing={isRefreshing}
        onRefresh={handleGlobalRefresh}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onLogout={onLogout}
        onNavigateTab={setActiveTab}
      />

      {/* Tabs navigation */}
      <nav className="border-b border-sand bg-ivory-surface/90 backdrop-blur-sm dark:border-midnight-border dark:bg-midnight-card/70">
        <div className="mx-auto flex max-w-[1440px] items-center gap-1.5 overflow-x-auto px-4 py-2 sm:px-6">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            const showAiWarningDot =
              tab.id === 'ai' &&
              Boolean(
                aiQuotas.data?.models.some(
                  (m) => m.status === 'critical' || m.status === 'warning'
                )
              );
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-navy text-white shadow-sm dark:bg-champagne dark:text-midnight-canvas'
                    : 'text-slate-700 hover:bg-ivory-deep/70 hover:text-navy dark:text-slate-300 dark:hover:bg-midnight-elevated dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
                {showAiWarningDot && (
                  <span
                    className="h-2 w-2 rounded-full bg-amber-400"
                    title="Un modèle IA approche ou a atteint son quota"
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Main 12-column grid */}
      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
        {activeTab === 'morning' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <GscCard
                data={gsc.data}
                isLoading={gsc.isLoading}
                compareMode={gscCompareMode}
                onCompareModeChange={setGscCompareMode}
                periodDays={gscPeriodDays}
                onPeriodDaysChange={setGscPeriodDays}
                theme={theme}
                compact
              />
            </div>
            <div className="lg:col-span-5">
              <SeoTechCard
                data={seoTech.data}
                isLoading={seoTech.isLoading}
                onScanNow={() => runSeoScan.mutate()}
                isScanning={runSeoScan.isPending}
                compact
              />
            </div>

            <div className="lg:col-span-7">
              <PressWatchCard
                data={press.data}
                isLoading={press.isLoading}
                onRefresh={() => refreshPress.mutate()}
                isRefreshing={refreshPress.isPending}
                onToggleBookmark={(id, bookmarked) => toggleBookmark.mutate({ id, bookmarked })}
                limit={5}
              />
            </div>
            <div className="flex flex-col gap-5 lg:col-span-5">
              <ConstantContactCard
                data={constantContact.data}
                isLoading={constantContact.isLoading}
                compact
                onOpenDetail={() => setActiveTab('constant-contact')}
              />
              <ReviewsCard data={reviews.data} isLoading={reviews.isLoading} compact />
              <GithubVercelCard data={githubVercel.data} isLoading={githubVercel.isLoading} compact />
              <ShopifyCard
                data={shopify.data}
                isLoading={shopify.isLoading}
                compact
                onOpenDetail={() => setActiveTab('shopify')}
              />
            </div>
          </div>
        )}

        {activeTab === 'marketing' && (
          <div className="space-y-4 lg:space-y-5">
            <GscCard
              data={gsc.data}
              isLoading={gsc.isLoading}
              compareMode={gscCompareMode}
              onCompareModeChange={setGscCompareMode}
              periodDays={gscPeriodDays}
              onPeriodDaysChange={setGscPeriodDays}
              theme={theme}
            />

            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12 lg:gap-5">
              <div className="flex flex-col gap-4 lg:col-span-6 lg:gap-5">
                <ReviewsCard
                  data={reviews.data}
                  isLoading={reviews.isLoading}
                  isFetching={reviews.isFetching}
                  sort={reviewSort}
                  filter={reviewFilter}
                  onSortChange={setReviewSort}
                  onFilterChange={setReviewFilter}
                />
              </div>

              <div className="flex flex-col gap-4 lg:col-span-6 lg:gap-5">
                <ConstantContactCard
                  data={constantContact.data}
                  isLoading={constantContact.isLoading}
                  isFetching={constantContact.isFetching || refreshConstantContact.isPending}
                  compact
                  onRefresh={() => refreshConstantContact.mutate()}
                  onOpenDetail={() => setActiveTab('constant-contact')}
                  detailLabel="Studio Email →"
                />
                <PressWatchCard
                  data={press.data}
                  isLoading={press.isLoading}
                  onRefresh={() => refreshPress.mutate()}
                  isRefreshing={refreshPress.isPending}
                  onToggleBookmark={(id, bookmarked) => toggleBookmark.mutate({ id, bookmarked })}
                />
                <QuickLinksCard />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'constant-contact' && (
          <ConstantContactTab
            data={constantContact.data}
            isLoading={constantContact.isLoading}
            isFetching={constantContact.isFetching || refreshConstantContact.isPending}
            onRefresh={() => refreshConstantContact.mutate()}
            onDisconnect={() => disconnectConstantContact.mutate()}
            isDisconnecting={disconnectConstantContact.isPending}
          />
        )}

        {activeTab === 'shopify' && (
          <ShopifyTab
            data={shopify.data}
            isLoading={shopify.isLoading}
            theme={theme}
          />
        )}

        {activeTab === 'dev' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-12">
              <SeoTechCard
                data={seoTech.data}
                isLoading={seoTech.isLoading}
                onScanNow={() => runSeoScan.mutate()}
                isScanning={runSeoScan.isPending}
              />
            </div>
            <div className="lg:col-span-8">
              <GithubVercelCard data={githubVercel.data} isLoading={githubVercel.isLoading} />
            </div>
            <div className="flex flex-col gap-5 lg:col-span-4">
              <UptimeCard data={health.data} isLoading={health.isLoading} />
              <WebVitalsCard data={seoTech.data} isLoading={seoTech.isLoading} />
            </div>
          </div>
        )}

        {activeTab === 'ai' && (
          <AiQuotasTab
            data={aiQuotas.data}
            isLoading={aiQuotas.isLoading}
            isRefreshingCatalog={refreshAiCatalog.isPending}
            onRefreshCatalog={() => refreshAiCatalog.mutate()}
            onSaveConfig={async (payload) => {
              await updateAiQuotaConfig.mutateAsync(payload);
            }}
            isSavingConfig={updateAiQuotaConfig.isPending}
            onResetToday={async () => {
              await resetAiUsageToday.mutateAsync();
            }}
            isResettingToday={resetAiUsageToday.isPending}
            theme={theme}
          />
        )}
      </main>
    </div>
  );
}
