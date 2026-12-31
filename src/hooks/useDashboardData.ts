import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';
import type {
  AiModelQuotaLimits,
  AiQuotasResponse,
  AiTierId,
  GbpReviewFilter,
  GbpReviewSort,
  GbpReviewsResponse,
  GeminiModelId,
  GithubVercelResponse,
  GscCompareMode,
  GscPeriodDays,
  GscResponse,
  HealthResponse,
  PressDraftResponse,
  PressResponse,
  PublishReviewReplyResponse,
  ReviewReplyResponse,
  SeoTechReport,
  ShopifyResponse,
} from '../lib/types';

export function useHealth(enabled: boolean) {
  return useQuery({
    queryKey: ['health'],
    queryFn: () => apiFetch<HealthResponse>('/api/health'),
    enabled,
    refetchInterval: 60_000,
  });
}

export function useSeoTech(enabled: boolean) {
  return useQuery({
    queryKey: ['seo-tech'],
    queryFn: () => apiFetch<SeoTechReport>('/api/seo-tech'),
    enabled,
  });
}

export function useRunSeoTechScan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch<SeoTechReport>('/api/seo-tech', {
        method: 'POST',
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(['seo-tech'], data);
    },
  });
}

export function useGithubVercel(enabled: boolean) {
  return useQuery({
    queryKey: ['github-vercel'],
    queryFn: () => apiFetch<GithubVercelResponse>('/api/github-vercel'),
    enabled,
  });
}

export function usePressWatch(enabled: boolean) {
  return useQuery({
    queryKey: ['press'],
    queryFn: () => apiFetch<PressResponse>('/api/press'),
    enabled,
  });
}

export function useRefreshPress() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch<PressResponse>('/api/press', {
        method: 'POST',
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(['press'], data);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['ai-quotas'] });
    },
  });
}

export function useTogglePressBookmark() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { id: string; bookmarked: boolean }) =>
      apiFetch<PressResponse>('/api/press', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(['press'], data);
    },
  });
}

export function useGeneratePressDraft() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      id: string;
      title: string;
      source: string;
      url: string;
      summary?: string;
      force?: boolean;
      model?: GeminiModelId;
    }) =>
      apiFetch<PressDraftResponse>('/api/press-draft', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['ai-quotas'] });
    },
  });
}

export function useGsc(
  enabled: boolean,
  compareMode: GscCompareMode = 'prev',
  periodDays: GscPeriodDays = 28
) {
  return useQuery({
    queryKey: ['gsc', compareMode, periodDays],
    queryFn: () =>
      apiFetch<GscResponse>(`/api/gsc?compare=${compareMode}&days=${periodDays}`),
    enabled,
  });
}

export function fetchReviewsPage(
  sort: GbpReviewSort,
  filter: GbpReviewFilter,
  pageToken?: string
) {
  const params = new URLSearchParams({ sort, filter });
  if (pageToken) params.set('pageToken', pageToken);
  return apiFetch<GbpReviewsResponse>(`/api/reviews?${params.toString()}`);
}

export function useReviews(
  enabled: boolean,
  sort: GbpReviewSort = 'recent',
  filter: GbpReviewFilter = 'all'
) {
  return useQuery({
    queryKey: ['reviews', sort, filter],
    queryFn: () => fetchReviewsPage(sort, filter),
    enabled,
  });
}

export function useGenerateReviewReply() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      author: string;
      rating: number;
      text: string;
      model?: GeminiModelId;
      inviteContact?: boolean;
    }) =>
      apiFetch<ReviewReplyResponse>('/api/reviews', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['ai-quotas'] });
    },
  });
}

export function usePublishReviewReply() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { reviewName: string; comment: string }) =>
      apiFetch<PublishReviewReplyResponse>('/api/reviews', {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['reviews'] });
    },
  });
}

export function useShopify(enabled: boolean) {
  return useQuery({
    queryKey: ['shopify'],
    queryFn: () => apiFetch<ShopifyResponse>('/api/shopify'),
    enabled,
  });
}

export function useAiQuotas(enabled: boolean) {
  return useQuery({
    queryKey: ['ai-quotas'],
    queryFn: () => apiFetch<AiQuotasResponse>('/api/ai-quotas'),
    enabled,
    refetchInterval: 60_000,
  });
}

export function useRefreshAiCatalog() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiFetch<AiQuotasResponse>('/api/ai-quotas?refresh=1'),
    onSuccess: (data) => {
      queryClient.setQueryData(['ai-quotas'], data);
    },
  });
}

export function useUpdateAiQuotaConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      tier?: AiTierId;
      limits?: Record<string, Partial<AiModelQuotaLimits>>;
      resetToDefaults?: boolean;
    }) =>
      apiFetch<AiQuotasResponse>('/api/ai-quotas', {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(['ai-quotas'], data);
    },
  });
}

export function useResetAiUsageToday() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch<AiQuotasResponse>('/api/ai-quotas', {
        method: 'DELETE',
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(['ai-quotas'], data);
    },
  });
}
