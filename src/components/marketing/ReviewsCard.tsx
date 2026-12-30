import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  MessageSquareHeart,
  Sparkles,
  Star,
} from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Skeleton } from '../ui/Skeleton';
import { formatNumber } from '../../lib/format';
import { useGenerateReviewReply } from '../../hooks/useDashboardData';
import type { GbpReview, GbpReviewsResponse } from '../../lib/types';

interface ReviewsCardProps {
  data?: GbpReviewsResponse;
  isLoading: boolean;
  compact?: boolean;
}

function StarRow({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`h-3.5 w-3.5 ${
            n <= rating
              ? rating <= 3
                ? 'fill-rose-500 text-rose-500'
                : 'fill-champagne text-champagne'
              : 'text-sand-strong dark:text-slate-600'
          }`}
        />
      ))}
    </span>
  );
}

export function ReviewsCard({ data, isLoading, compact = false }: ReviewsCardProps) {
  const replyMutation = useGenerateReviewReply();
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [errorById, setErrorById] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleDraftReply = async (review: GbpReview) => {
    setLoadingId(review.id);
    setErrorById((prev) => ({ ...prev, [review.id]: '' }));
    try {
      const result = await replyMutation.mutateAsync({
        author: review.author,
        rating: review.rating,
        text: review.text,
      });
      setReplies((prev) => ({ ...prev, [review.id]: result.reply }));
    } catch (err) {
      setErrorById((prev) => ({
        ...prev,
        [review.id]: err instanceof Error ? err.message : 'Erreur IA',
      }));
    } finally {
      setLoadingId(null);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const visibleReviews = data ? (compact ? data.reviews.slice(0, 2) : data.reviews) : [];

  return (
    <Card
      title="Avis Google Business Profile"
      subtitle={
        data
          ? `${data.placeName} · ${formatNumber(data.totalReviews)} avis au total`
          : 'Note moyenne & réponses IA'
      }
      icon={<MessageSquareHeart className="h-4 w-4" />}
      action={
        data ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {data.lowRatingCount > 0 && (
              <Badge variant="rose">
                <AlertTriangle className="h-3 w-3" />
                {data.lowRatingCount} avis ≤ 3★
              </Badge>
            )}
            <Badge variant={data.configured ? 'emerald' : 'amber'}>
              {data.configured ? `${data.rating.toFixed(1)} ★` : `Aperçu · ${data.rating.toFixed(1)} ★`}
            </Badge>
          </div>
        ) : null
      }
    >
      {isLoading || !data ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : (
        <div className="space-y-3">
          {!data.configured && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-200">
              {data.error ? (
                <>
                  <strong>Erreur Google Places</strong> : {data.error}
                </>
              ) : (
                <>
                  Mode aperçu — Ajouter <code className="font-mono font-semibold">GBP_PLACE_ID</code>{' '}
                  (et activer <em>Places API (New)</em> sur votre clé Google Cloud) dans Vercel.
                </>
              )}
            </div>
          )}

          {/* Rating Summary */}
          <div className="flex items-center justify-between rounded-xl border border-sand bg-ivory-surface px-4 py-3 dark:border-midnight-border dark:bg-midnight-elevated">
            <div className="flex items-center gap-3">
              <span className="tabular-nums text-3xl font-bold tracking-tight text-navy dark:text-white">
                {data.rating.toFixed(1)}
              </span>
              <div>
                <StarRow rating={Math.round(data.rating)} />
                <p className="mt-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  {formatNumber(data.totalReviews)} avis Google
                </p>
              </div>
            </div>
            <a
              href={data.googleMapsUri}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-sand bg-white px-2.5 py-1.5 text-[11px] font-semibold text-navy transition hover:border-champagne hover:bg-champagne-soft/50 dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-100 dark:hover:border-champagne/60"
            >
              Ouvrir la fiche
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          {/* Reviews List */}
          <ul className="space-y-2.5">
            {visibleReviews.map((review) => {
              const draft = replies[review.id];
              const isDrafting = loadingId === review.id;
              const errMsg = errorById[review.id];
              return (
                <li
                  key={review.id}
                  className={`rounded-xl border p-3.5 text-xs ${
                    review.needsAttention
                      ? 'border-rose-300 bg-rose-50/70 dark:border-rose-800/70 dark:bg-rose-950/35'
                      : 'border-sand bg-ivory-surface/50 dark:border-midnight-border dark:bg-midnight-elevated/60'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-navy dark:text-white">
                        {review.author}
                      </span>
                      <StarRow rating={review.rating} />
                      {review.needsAttention && <Badge variant="rose">À traiter</Badge>}
                    </div>
                    <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                      {review.relativeTime}
                    </span>
                  </div>

                  {review.text && (
                    <p className="mt-1.5 leading-relaxed text-slate-700 dark:text-slate-200">
                      {review.text}
                    </p>
                  )}

                  {!compact && (
                    <div className="mt-2.5">
                      <button
                        type="button"
                        onClick={() => void handleDraftReply(review)}
                        disabled={isDrafting}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-sand bg-white px-2.5 py-1.5 text-[11px] font-semibold text-navy transition hover:border-champagne hover:bg-champagne-soft/50 disabled:opacity-50 dark:border-midnight-border-strong dark:bg-midnight-card dark:text-champagne-light dark:hover:border-champagne/60"
                      >
                        {isDrafting ? (
                          <>
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Rédaction IA...
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-3 w-3 text-champagne-dark dark:text-champagne-light" />
                            {draft ? 'Régénérer la réponse IA' : 'Brouillon de réponse IA'}
                          </>
                        )}
                      </button>

                      {errMsg && (
                        <p className="mt-1.5 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                          {errMsg}
                        </p>
                      )}

                      {draft && (
                        <div className="mt-2.5 rounded-xl border border-champagne/55 bg-champagne-soft/60 p-3 dark:border-champagne/35 dark:bg-midnight-card">
                          <div className="mb-1.5 flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-champagne-dark dark:text-champagne-light">
                              Brouillon de réponse (EN)
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopy(review.id, draft)}
                              className="inline-flex items-center gap-1 rounded-md border border-sand bg-white px-2 py-0.5 text-[11px] font-semibold text-navy hover:border-champagne dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-100"
                            >
                              {copiedId === review.id ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-600" />
                                  Copié
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  Copier
                                </>
                              )}
                            </button>
                          </div>
                          <textarea
                            rows={4}
                            value={draft}
                            onChange={(e) =>
                              setReplies((prev) => ({ ...prev, [review.id]: e.target.value }))
                            }
                            className="w-full resize-y rounded-lg border border-sand bg-white p-2.5 text-xs leading-relaxed text-slate-800 outline-none focus:border-navy dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-100 dark:focus:border-champagne"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Card>
  );
}
