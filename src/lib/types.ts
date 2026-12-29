import type {
  AuthMeResponse,
  GithubVercelResponse,
  GscResponse,
  HealthEndpoint,
  HealthResponse,
  PressArticle,
  PressResponse,
  PressSentiment,
  SeoRouteCheck,
  SeoTechReport,
  ShopifyResponse,
  VercelDeployment,
  WebVitalMetricSet,
  WebVitalRouteResult,
} from '../../api/_lib/types';

export type {
  AuthMeResponse,
  GithubVercelResponse,
  GscResponse,
  HealthEndpoint,
  HealthResponse,
  PressArticle,
  PressResponse,
  PressSentiment,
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
