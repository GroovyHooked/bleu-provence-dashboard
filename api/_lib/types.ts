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
  compareDate?: string;
  compareClicks?: number;
  compareImpressions?: number;
}

export interface GscQueryRow {
  query: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
  isPriority: boolean;
}

export interface GscKpis {
  clicks: number;
  clicksDeltaPct: number;
  impressions: number;
  impressionsDeltaPct: number;
  ctr: number;
  ctrDeltaPct: number;
  position: number;
  positionDelta: number;
}

export type GscCompareMode = 'prev' | 'yoy';

export interface GscDecliningPage {
  page: string;
  path: string;
  clicks: number;
  previousClicks: number;
  clicksDelta: number;
  clicksDeltaPct: number;
  impressions: number;
}

export interface GscResponse {
  configured: boolean;
  siteUrl: string;
  compareMode: GscCompareMode;
  periodLabel: string;
  comparePeriodLabel: string;
  kpis: GscKpis;
  timeSeries: GscDailyPoint[];
  queries: GscQueryRow[];
  quickWins: GscQueryRow[];
  decliningPages: GscDecliningPage[];
  error?: string;
}

export type GeminiModelId =
  | 'auto'
  | 'gemini-helium'
  | 'gemini-4-hydrogen'
  | 'gemini-3.8-flash'
  | 'gemini-3.5-flash-lite'
  | 'gemini-flash-latest'
  | 'gemini-flash-lite-latest';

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
