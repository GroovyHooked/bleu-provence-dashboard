export interface AuthMeResponse {
  authenticated: boolean;
}

export interface HealthEndpoint {
  id: 'site' | 'shopify' | 'resy' | 'vins';
  label: string;
  url: string;
  ok: boolean;
  status: number | null;
  latencyMs: number;
  error?: string;
}

export interface HealthResponse {
  checkedAt: string;
  endpoints: HealthEndpoint[];
}

export interface SeoRouteCheck {
  path: string;
  url: string;
  status: number | null;
  ok: boolean;
  ssgOk: boolean;
  title: string | null;
  h1: string | null;
  canonical: string | null;
  jsonLdCount: number;
  issues: string[];
  error?: string;
}

export interface RobotsCheck {
  url: string;
  status: number | null;
  contentType: string | null;
  ok: boolean;
  error?: string;
}

export interface SitemapCheck {
  url: string;
  status: number | null;
  contentType: string | null;
  ok: boolean;
  locCount: number;
  error?: string;
}

export interface WebVitalMetricSet {
  performance: number | null;
  lcpMs: number | null;
  inpMs: number | null;
  cls: number | null;
  error?: string;
}

export interface WebVitalRouteResult {
  path: string;
  url: string;
  mobile: WebVitalMetricSet;
  desktop: WebVitalMetricSet;
}

export interface SeoTechReport {
  scannedAt: string;
  source: 'redis' | 'memory' | 'live';
  baseUrl: string;
  routes: SeoRouteCheck[];
  robots: RobotsCheck;
  sitemap: SitemapCheck;
  webVitals: WebVitalRouteResult[];
  webVitalsConfigured: boolean;
  hasCriticalIssue: boolean;
  criticalReasons: string[];
}

export interface GitHubCommit {
  sha: string;
  shortSha: string;
  message: string;
  author: string;
  date: string;
  url: string;
}

export interface GitHubPullRequest {
  number: number;
  title: string;
  branch: string;
  author: string;
  url: string;
  createdAt: string;
}

export interface VercelDeployment {
  id: string;
  target: 'production' | 'preview';
  state: string;
  branch: string;
  commitMessage: string;
  createdAt: string;
  readyAt: string | null;
  durationSec: number | null;
  url: string;
  inspectorUrl: string;
}

export interface GithubVercelResponse {
  configured: boolean;
  githubConfigured: boolean;
  vercelConfigured: boolean;
  missingVars: string[];
  checkedAt: string;
  repo: string | null;
  commits: GitHubCommit[];
  pullRequests: GitHubPullRequest[];
  productionDeployment: VercelDeployment | null;
  previewDeployments: VercelDeployment[];
  errors: string[];
}

export type PressSentiment = 'positif' | 'neutre' | 'négatif';

export interface PressArticle {
  id: string;
  title: string;
  url: string;
  source: string;
  publishedAt: string;
  query: string;
  bookmarked: boolean;
  sentiment?: PressSentiment;
  summary?: string;
}

export interface PressResponse {
  updatedAt: string;
  source: 'redis' | 'memory' | 'live';
  perplexityEnabled: boolean;
  aiSummary?: string;
  articles: PressArticle[];
}

export interface GscDailyPoint {
  date: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
  compareDate?: string;
  compareClicks?: number;
  compareImpressions?: number;
  compareCtr?: number;
  comparePosition?: number;
}

export interface GscQueryRow {
  query: string;
  clicks: number;
  previousClicks?: number;
  clicksDelta?: number;
  clicksDeltaPct?: number;
  impressions: number;
  previousImpressions?: number;
  ctr: number;
  position: number;
  previousPosition?: number;
  positionDelta?: number;
  isPriority: boolean;
  isBrand?: boolean;
  isNew?: boolean;
}

export interface GscKpis {
  clicks: number;
  previousClicks?: number;
  clicksDeltaPct: number;
  impressions: number;
  previousImpressions?: number;
  impressionsDeltaPct: number;
  ctr: number;
  previousCtr?: number;
  ctrDeltaPct: number;
  position: number;
  previousPosition?: number;
  positionDelta: number;
}

export type GscCompareMode = 'prev' | 'yoy';
export type GscPeriodDays = 7 | 28 | 90;

export interface GscPageRow {
  page: string;
  path: string;
  clicks: number;
  previousClicks: number;
  clicksDelta: number;
  clicksDeltaPct: number;
  impressions: number;
  previousImpressions?: number;
  impressionsDeltaPct?: number;
  ctr?: number;
  position?: number;
  previousPosition?: number;
  positionDelta?: number;
  sharePct?: number;
  isNew?: boolean;
}

export type GscDecliningPage = GscPageRow;

export interface GscDeviceRow {
  device: string;
  label: string;
  clicks: number;
  previousClicks?: number;
  clicksDeltaPct?: number;
  sharePct: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface GscCountryRow {
  code: string;
  label: string;
  clicks: number;
  sharePct: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface GscBrandSplit {
  brandClicks: number;
  brandImpressions: number;
  brandSharePct: number;
  brandClicksDeltaPct?: number;
  nonBrandClicks: number;
  nonBrandImpressions: number;
  nonBrandSharePct: number;
  nonBrandClicksDeltaPct?: number;
}

export interface GscSitemapInfo {
  path: string;
  lastSubmitted: string | null;
  lastDownloaded: string | null;
  isPending: boolean;
  warnings: number;
  errors: number;
  submitted: number;
  indexed: number;
}

export interface GscResponse {
  configured: boolean;
  siteUrl: string;
  compareMode: GscCompareMode;
  periodDays: GscPeriodDays;
  periodLabel: string;
  comparePeriodLabel: string;
  kpis: GscKpis;
  timeSeries: GscDailyPoint[];
  queries: GscQueryRow[];
  topQueries: GscQueryRow[];
  risingQueries: GscQueryRow[];
  quickWins: GscQueryRow[];
  risingPages: GscPageRow[];
  decliningPages: GscPageRow[];
  topPages: GscPageRow[];
  devices: GscDeviceRow[];
  countries: GscCountryRow[];
  brandSplit: GscBrandSplit;
  sitemaps: GscSitemapInfo[];
  error?: string;
}

export type GeminiModelId =
  | 'auto'
  | 'gemini-helium'
  | 'gemini-4-hydrogen'
  | 'gemini-3.8-flash'
  | 'gemini-3.6-flash'
  | 'gemini-3.5-flash-lite'
  | 'gemini-3.1-flash-lite'
  | 'gemini-3-flash-preview'
  | 'gemma-4-31b-it'
  | 'gemma-4-26b-a4b-it'
  | 'gemini-flash-latest'
  | 'gemini-flash-lite-latest'
  | 'gemini-4-carbon'
  | 'gemini-4-neon'
  | 'gemini-4-argon'
  | 'gemini-3.1-pro-preview';

export type AiFeatureSource = 'reviews' | 'press-draft' | 'press-watch';
export type AiCallStatus = 'ok' | 'rate_limited' | 'error';
export type AiTierId = 'free' | 'tier1' | 'tier2' | 'tier3';

export interface AiModelQuotaLimits {
  rpm: number;
  tpm: number;
  rpd: number;
}

export interface AiUsageEvent {
  id: string;
  timestamp: string;
  model: string;
  requestedModel: string;
  feature: AiFeatureSource;
  status: AiCallStatus;
  promptTokens: number;
  candidatesTokens: number;
  thoughtsTokens: number;
  totalTokens: number;
  latencyMs: number;
  error?: string;
}

export interface AiModelDailyUsage {
  requests: number;
  errors: number;
  rateLimited: number;
  promptTokens: number;
  candidatesTokens: number;
  thoughtsTokens: number;
  totalTokens: number;
  avgLatencyMs: number | null;
  lastUsedAt: string | null;
  lastStatus: AiCallStatus | null;
  lastError: string | null;
  lastRateLimitedAt: string | null;
  byFeature: {
    reviews: number;
    pressDraft: number;
    pressWatch: number;
  };
}

export interface AiModelQuotaCardData {
  id: string;
  provider: 'gemini' | 'perplexity';
  tierRequirement: 'free' | 'paid';
  label: string;
  shortLabel: string;
  role: string;
  hint: string;
  isAlias: boolean;
  thinkingEnabled: boolean;
  isDefaultFallback: boolean;
  liveAvailable: boolean | null;
  liveDisplayName?: string;
  liveDescription?: string;
  inputTokenLimit: number | null;
  outputTokenLimit: number | null;
  limits: AiModelQuotaLimits;
  defaultLimits: AiModelQuotaLimits;
  isCustomLimits: boolean;
  usedToday: AiModelDailyUsage;
  liveWindow: {
    rpm: number;
    tpm: number;
  };
  status: 'ok' | 'warning' | 'critical' | 'unavailable';
  rpdPct: number | null;
  rpmPct: number | null;
  tpmPct: number | null;
}

export interface AiDailyHistoryPoint {
  datePt: string;
  label: string;
  requests: number;
  errors: number;
  rateLimited: number;
  totalTokens: number;
  byModel: Record<string, number>;
}

export interface AiQuotasResponse {
  checkedAt: string;
  quotaDatePt: string;
  nextResetAt: string;
  geminiConfigured: boolean;
  perplexityConfigured: boolean;
  redisConfigured: boolean;
  configuredServerModel: string | null;
  defaultFallbackOrder: string[];
  tier: AiTierId;
  catalogCheckedAt: string | null;
  catalogError?: string;
  totalsToday: {
    requests: number;
    errors: number;
    rateLimited: number;
    promptTokens: number;
    candidatesTokens: number;
    thoughtsTokens: number;
    totalTokens: number;
    liveRpm: number;
    liveTpm: number;
    byFeature: {
      reviews: number;
      pressDraft: number;
      pressWatch: number;
    };
  };
  models: AiModelQuotaCardData[];
  history7d: AiDailyHistoryPoint[];
  recentEvents: AiUsageEvent[];
}

export interface PressDraftResponse {
  instagram: string;
  facebook: string;
  newsletterSubject: string;
  newsletterBody: string;
  newsletterCta: string;
  generatedAt: string;
  model?: string;
  cached?: boolean;
}

export type GbpReviewSort = 'recent' | 'lowest' | 'highest';
export type GbpReviewFilter = 'all' | 'low' | 'unreplied';
export type GbpReviewSource = 'gbp' | 'places' | 'demo';

export interface GbpReviewReply {
  comment: string;
  updatedAt: string;
}

export interface GbpReview {
  id: string;
  reviewName?: string;
  author: string;
  rating: number;
  relativeTime: string;
  publishedAt: string;
  text: string;
  needsAttention: boolean;
  reply?: GbpReviewReply;
}

export interface GbpReviewsResponse {
  configured: boolean;
  source: GbpReviewSource;
  placeName: string;
  rating: number;
  totalReviews: number;
  googleMapsUri: string;
  lowRatingCount: number;
  unrepliedCount: number;
  sort: GbpReviewSort;
  filter: GbpReviewFilter;
  nextPageToken?: string;
  reviews: GbpReview[];
  error?: string;
}

export interface ReviewReplyResponse {
  reply: string;
  generatedAt: string;
  model?: string;
}

export interface PublishReviewReplyResponse {
  ok: boolean;
  reply: GbpReviewReply;
}

export interface ShopifyOrder {
  id: string;
  name: string;
  createdAt: string;
  customer: string;
  total: number;
  currency: string;
  financialStatus: string;
}

export interface ShopifyLowStockProduct {
  id: string;
  productId: string;
  variantId: string;
  title: string;
  variantTitle: string | null;
  sku: string | null;
  vendor: string | null;
  productType: string | null;
  price: number | null;
  inventoryQuantity: number;
  inventoryPolicy: 'deny' | 'continue';
  sold30d: number;
  revenue30d: number;
  lastSoldAt: string | null;
  estimatedDaysLeft: number | null;
  updatedAt: string | null;
  adminUrl: string;
}

export interface ShopifyInventorySummary {
  threshold: number;
  totalActiveProducts: number;
  totalTrackedVariants: number;
  criticalCount: number;
  warningCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  sellingAtRiskCount: number;
  lowStockRetailValue: number;
  catalogTruncated: boolean;
  adminInventoryUrl: string;
}

export interface ShopifyResponse {
  configured: boolean;
  storeDomain: string;
  revenue30d: number;
  currency: string;
  orderCount30d: number;
  averageOrderValue: number;
  recentOrders: ShopifyOrder[];
  lowStockProducts: ShopifyLowStockProduct[];
  inventorySummary: ShopifyInventorySummary;
  error?: string;
}

export interface ConstantContactConsentCounts {
  explicit: number;
  implicit: number;
  pending: number;
  unsubscribed: number;
  activeTotal: number;
  total: number;
}

export interface ConstantContactList {
  id: string;
  name: string;
  membershipCount: number;
  favorite: boolean;
}

export interface ConstantContactCampaignSummary {
  campaignId: string;
  campaignActivityId?: string;
  name: string;
  status: 'sent' | 'draft' | 'scheduled' | 'other';
  rawStatus: string;
  lastSentDate: string | null;
  updatedAt: string | null;
  formatType?: number;
  sends: number;
  opens: number;
  clicks: number;
  didNotOpen: number;
  bounces: number;
  unsubscribes: number;
  spamReports: number;
  openRate: number;
  clickRate: number;
  bounceRate: number;
  unsubscribeRate: number;
  editUrl: string;
}

export interface ConstantContactKpis {
  activeContacts: number;
  unsubscribedContacts: number;
  sentCampaignsCount: number;
  draftCampaignsCount: number;
  avgOpenRate: number;
  avgClickRate: number;
  avgBounceRate: number;
  avgUnsubscribeRate: number;
}

export interface ConstantContactResponse {
  configured: boolean;
  oauthAppConfigured: boolean;
  connected: boolean;
  source: 'redis' | 'memory' | 'live' | 'unconfigured';
  checkedAt: string;
  kpis: ConstantContactKpis;
  consentCounts: ConstantContactConsentCounts | null;
  lists: ConstantContactList[];
  campaigns: ConstantContactCampaignSummary[];
  drafts: ConstantContactCampaignSummary[];
  fromEmail: string | null;
  error?: string;
}

export type NewsletterContentType =
  | 'article'
  | 'event'
  | 'recipe'
  | 'press'
  | 'chef_special'
  | 'wine_tasting'
  | 'music_event'
  | 'holiday_event'
  | 'misc';

export interface ScrapedSiteContent {
  url: string;
  title: string | null;
  description: string | null;
  imageUrl: string | null;
  eventDate: string | null;
  publishedAt: string | null;
  excerpt: string | null;
}

export interface NewsletterDraftResponse {
  contentType: NewsletterContentType;
  subject: string;
  preheader: string;
  eyebrow: string;
  headline: string;
  bodyParagraphs: string[];
  ctaLabel: string;
  ctaUrl: string;
  imageUrl: string | null;
  eventDate: string | null;
  html: string;
  model: string;
  generatedAt: string;
  scraped?: ScrapedSiteContent;
}

export interface CreateCcDraftResponse {
  ok: boolean;
  campaignId: string;
  campaignActivityId: string;
  name: string;
  editUrl: string;
}

export interface SendCcTestResponse {
  ok: boolean;
  campaignActivityId: string;
  recipients: string[];
}

export interface IngestEventItemSummary {
  emailId: string;
  subject: string;
  from: string;
  action: 'created' | 'ignored' | 'duplicate' | 'error';
  isEvent?: boolean;
  title?: string;
  eventDate?: string | null;
  needsClarification?: boolean;
  notionPageId?: string | null;
  notionPageUrl?: string | null;
  error?: string;
}

export interface IngestEventsResponse {
  dryRun: boolean;
  scanned: number;
  created: number;
  ignored: number;
  errors: string[];
  items: IngestEventItemSummary[];
}

export interface TriggerNewsletterItemSummary {
  pageId: string;
  title: string;
  eventDate: string;
  contentType: NewsletterContentType;
  subject: string;
  preheader: string;
  headline: string;
  ctaUrl: string;
  ccCampaignId?: string;
  ccEditUrl?: string;
  testEmailSent: boolean;
  testEmailRecipients?: string[];
  testEmailError?: string;
  notionUpdated: boolean;
  htmlPreviewLength?: number;
}

export interface TriggerNewslettersResponse {
  dryRun: boolean;
  todayIso: string;
  dueCount: number;
  processed: TriggerNewsletterItemSummary[];
  errors: string[];
}

