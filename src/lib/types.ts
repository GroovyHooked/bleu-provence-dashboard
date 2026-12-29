import type {
  AuthMeResponse,
  GbpReview,
  GbpReviewsResponse,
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
  ReviewReplyResponse,
  SeoRouteCheck,
  SeoTechReport,
  ShopifyResponse,
  VercelDeployment,
  WebVitalMetricSet,
  WebVitalRouteResult,
} from '../../api/_lib/types';

export type {
  AuthMeResponse,
  GbpReview,
  GbpReviewsResponse,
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
  ReviewReplyResponse,
  SeoRouteCheck,
  SeoTechReport,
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
