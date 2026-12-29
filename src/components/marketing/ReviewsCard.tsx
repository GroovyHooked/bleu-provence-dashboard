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
          className={`h-3 w-3 ${
            n <= rating
              ? rating <= 3
                ? 'fill-rose-500 text-rose-500'
                : 'fill-champagne text-champagne'
              : 'text-slate-200 dark:text-slate-700'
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
          <div className="flex items-center gap-1.5">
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
            <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300">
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
          <div className="flex items-center justify-between rounded-xl border border-sand/70 bg-ivory/50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="flex items-center gap-3">
              <span className="tabular-nums text-2xl font-semibold text-navy dark:text-white">
                {data.rating.toFixed(1)}
              </span>
              <div>
                <StarRow rating={Math.round(data.rating)} />
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {formatNumber(data.totalReviews)} avis Google
                </p>
              </div>
            </div>
            <a
              href={data.googleMapsUri}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-sand bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-600 transition hover:border-champagne hover:text-navy dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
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
                  className={`rounded-xl border p-3 text-xs ${
                    review.needsAttention
                      ? 'border-rose-200 bg-rose-50/40 dark:border-rose-900/60 dark:bg-rose-950/20'
                      : 'border-sand/80 bg-white dark:border-slate-800 dark:bg-slate-900/60'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        {review.author}
                      </span>
                      <StarRow rating={review.rating} />
                      {review.needsAttention && <Badge variant="rose">À traiter</Badge>}
                    </div>
                    <span className="text-[11px] text-slate-400">{review.relativeTime}</span>
                  </div>

                  {review.text && (
                    <p className="mt-1.5 leading-relaxed text-slate-600 dark:text-slate-300">
                      {review.text}
                    </p>
                  )}

                  {!compact && (
                    <div className="mt-2.5">
                      <button
                        type="button"
                        onClick={() => void handleDraftReply(review)}
                        disabled={isDrafting}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-sand bg-ivory/70 px-2.5 py-1 text-[11px] font-medium text-navy transition hover:border-champagne hover:bg-white disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-champagne-light"
                      >
                        {isDrafting ? (
                          <>
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Rédaction IA...
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-3 w-3 text-champagne" />
                            {draft ? 'Régénérer la réponse IA' : 'Brouillon de réponse IA'}
                          </>
                        )}
                      </button>

                      {errMsg && (
                        <p className="mt-1.5 text-[11px] text-rose-600 dark:text-rose-400">
                          {errMsg}
                        </p>
                      )}

                      {draft && (
                        <div className="mt-2 rounded-xl border border-champagne/40 bg-ivory/70 p-2.5 dark:border-champagne/30 dark:bg-slate-800/80">
                          <div className="mb-1 flex items-center justify-between">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-champagne">
                              Brouillon de réponse (EN)
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopy(review.id, draft)}
                              className="inline-flex items-center gap-1 rounded-md border border-sand bg-white px-2 py-0.5 text-[11px] text-slate-600 hover:border-champagne hover:text-navy dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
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
                            className="w-full resize-y rounded-lg border border-sand/70 bg-white p-2 text-xs leading-relaxed text-slate-700 outline-none focus:border-navy dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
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
