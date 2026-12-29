import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';
import type {
  GbpReviewsResponse,
  GithubVercelResponse,
  GscCompareMode,
  GscResponse,
  HealthResponse,
  PressDraftResponse,
  PressResponse,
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
  return useMutation({
    mutationFn: (payload: {
      id: string;
      title: string;
      source: string;
      url: string;
      summary?: string;
      force?: boolean;
    }) =>
      apiFetch<PressDraftResponse>('/api/press-draft', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  });
}

export function useGsc(enabled: boolean, compareMode: GscCompareMode = 'prev') {
  return useQuery({
    queryKey: ['gsc', compareMode],
    queryFn: () => apiFetch<GscResponse>(`/api/gsc?compare=${compareMode}`),
    enabled,
  });
}

export function useReviews(enabled: boolean) {
  return useQuery({
    queryKey: ['reviews'],
    queryFn: () => apiFetch<GbpReviewsResponse>('/api/reviews'),
    enabled,
  });
}

export function useGenerateReviewReply() {
  return useMutation({
    mutationFn: (payload: { author: string; rating: number; text: string }) =>
      apiFetch<ReviewReplyResponse>('/api/reviews', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  });
}

export function useShopify(enabled: boolean) {
  return useQuery({
    queryKey: ['shopify'],
    queryFn: () => apiFetch<ShopifyResponse>('/api/shopify'),
    enabled,
  });
}
