import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';
import type { AuthMeResponse } from '../lib/types';

export function useAuth() {
  const queryClient = useQueryClient();

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => apiFetch<AuthMeResponse>('/api/auth/me'),
    staleTime: 60_000,
    retry: false,
  });

  const loginMutation = useMutation({
    mutationFn: (password: string) =>
      apiFetch<AuthMeResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ password }),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(['auth', 'me'], data);
    },
  });

  const logoutMutation = useMutation({
    mutationFn: () =>
      apiFetch<AuthMeResponse>('/api/auth/logout', {
        method: 'POST',
      }),
    onSuccess: () => {
      queryClient.clear();
      queryClient.setQueryData(['auth', 'me'], { authenticated: false });
    },
  });

  return {
    isAuthenticated: Boolean(meQuery.data?.authenticated),
    isLoading: meQuery.isLoading,
    login: loginMutation.mutateAsync,
    isLoggingIn: loginMutation.isPending,
    loginError: loginMutation.error instanceof Error ? loginMutation.error.message : null,
    logout: logoutMutation.mutateAsync,
  };
}
