import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';
import type {
  GithubVercelResponse,
  GscResponse,
  HealthResponse,
  PressResponse,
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

export function useGsc(enabled: boolean) {
  return useQuery({
    queryKey: ['gsc'],
    queryFn: () => apiFetch<GscResponse>('/api/gsc'),
    enabled,
  });
}

export function useShopify(enabled: boolean) {
  return useQuery({
    queryKey: ['shopify'],
    queryFn: () => apiFetch<ShopifyResponse>('/api/shopify'),
    enabled,
  });
}
