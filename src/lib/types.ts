import type {
  AuthMeResponse,
  GbpReview,
  GbpReviewFilter,
  GbpReviewReply,
  GbpReviewSort,
  GbpReviewSource,
  GbpReviewsResponse,
  GeminiModelId,
  GithubVercelResponse,
  GscCompareMode,
  GscDecliningPage,
  GscQueryRow,
  GscResponse,
  HealthEndpoint,
  HealthResponse,
  PressArticle,
  PressDraftResponse,
  PressResponse,
  PressSentiment,
  PublishReviewReplyResponse,
  ReviewReplyResponse,
  SeoRouteCheck,
  SeoTechReport,
  ShopifyInventorySummary,
  ShopifyLowStockProduct,
  ShopifyResponse,
  VercelDeployment,
  WebVitalMetricSet,
  WebVitalRouteResult,
} from '../../api/_lib/types';

export type {
  AuthMeResponse,
  GbpReview,
  GbpReviewFilter,
  GbpReviewReply,
  GbpReviewSort,
  GbpReviewSource,
  GbpReviewsResponse,
  GeminiModelId,
  GithubVercelResponse,
  GscCompareMode,
  GscDecliningPage,
  GscQueryRow,
  GscResponse,
  HealthEndpoint,
  HealthResponse,
  PressArticle,
  PressDraftResponse,
  PressResponse,
  PressSentiment,
  PublishReviewReplyResponse,
  ReviewReplyResponse,
  SeoRouteCheck,
  SeoTechReport,
  ShopifyInventorySummary,
  ShopifyLowStockProduct,
  ShopifyResponse,
  VercelDeployment,
  WebVitalMetricSet,
  WebVitalRouteResult,
};

export type DashboardTab = 'morning' | 'marketing' | 'dev';

export interface PriorityAlert {
  id: string;
  severity: 'critical' | 'warning';
  title: string;
  detail: string;
  tab: DashboardTab;
}
