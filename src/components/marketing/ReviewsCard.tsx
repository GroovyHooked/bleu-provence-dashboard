import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Filter,
  Loader2,
  MessageSquareHeart,
  Send,
  Sparkles,
  Star,
} from 'lucide-react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Skeleton } from '../ui/Skeleton';
import { AiModelSelect } from '../ui/AiModelSelect';
import { formatNumber } from '../../lib/format';
import { getGeminiModelLabel, useCardAiModel } from '../../lib/aiModels';
import {
  fetchReviewsPage,
  useGenerateReviewReply,
  usePublishReviewReply,
} from '../../hooks/useDashboardData';
import type {
  GbpReview,
  GbpReviewFilter,
  GbpReviewSort,
  GbpReviewsResponse,
} from '../../lib/types';

interface ReviewsCardProps {
  data?: GbpReviewsResponse;
  isLoading: boolean;
  isFetching?: boolean;
  compact?: boolean;
  sort?: GbpReviewSort;
  filter?: GbpReviewFilter;
  onSortChange?: (sort: GbpReviewSort) => void;
  onFilterChange?: (filter: GbpReviewFilter) => void;
}

const INITIAL_VISIBLE_REVIEWS = 4;
const LOAD_MORE_REVIEWS_STEP = 6;

const SORT_OPTIONS: Array<{ id: GbpReviewSort; label: string }> = [
  { id: 'recent', label: 'Plus récents' },
  { id: 'lowest', label: 'Plus mauvais' },
  { id: 'highest', label: 'Meilleurs' },
];

const FILTER_OPTIONS: Array<{ id: GbpReviewFilter; label: string; gbpOnly?: boolean }> = [
  { id: 'all', label: 'Tous' },
  { id: 'low', label: '≤ 3★' },
  { id: 'unreplied', label: 'Sans réponse', gbpOnly: true },
];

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

export function ReviewsCard({
  data,
  isLoading,
  isFetching = false,
  compact = false,
  sort = 'recent',
  filter = 'all',
  onSortChange,
  onFilterChange,
}: ReviewsCardProps) {
  const replyMutation = useGenerateReviewReply();
  const publishMutation = usePublishReviewReply();
  const { model: reviewModel, setModel: setReviewModel, activeOption } =
    useCardAiModel('bp_ai_model_reviews');

  const [replies, setReplies] = useState<Record<string, string>>({});
  const [replyModels, setReplyModels] = useState<Record<string, string>>({});
  const [inviteContactById, setInviteContactById] = useState<Record<string, boolean>>({});
  const [replyInviteContactById, setReplyInviteContactById] = useState<Record<string, boolean>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [publishedIds, setPublishedIds] = useState<Record<string, boolean>>({});
  const [errorById, setErrorById] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Pagination & progressive disclosure state for GBP API
  const [extraReviews, setExtraReviews] = useState<GbpReview[]>([]);
  const [nextToken, setNextToken] = useState<string | undefined>(undefined);
  const [loadingMore, setLoadingMore] = useState(false);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_REVIEWS);

  // Reset pagination when base data, sort, or filter changes
  useEffect(() => {
    setExtraReviews([]);
    setNextToken(data?.nextPageToken);
    setVisibleCount(INITIAL_VISIBLE_REVIEWS);
  }, [data, sort, filter]);

  const handleDraftReply = async (review: GbpReview) => {
    const inviteContact = inviteContactById[review.id] ?? false;
    setLoadingId(review.id);
    setErrorById((prev) => ({ ...prev, [review.id]: '' }));
    try {
      const result = await replyMutation.mutateAsync({
        author: review.author,
        rating: review.rating,
        text: review.text,
        model: reviewModel,
        inviteContact,
      });
      setReplies((prev) => ({ ...prev, [review.id]: result.reply }));
      setReplyInviteContactById((prev) => ({ ...prev, [review.id]: inviteContact }));
      if (result.model) {
        setReplyModels((prev) => ({ ...prev, [review.id]: result.model! }));
      }
    } catch (err) {
      setErrorById((prev) => ({
        ...prev,
        [review.id]: err instanceof Error ? err.message : 'Erreur IA',
      }));
    } finally {
      setLoadingId(null);
    }
  };

  const handlePublishReply = async (review: GbpReview) => {
    const comment = replies[review.id]?.trim();
    if (!review.reviewName || !comment) return;
    setPublishingId(review.id);
    setErrorById((prev) => ({ ...prev, [review.id]: '' }));
    try {
      await publishMutation.mutateAsync({
        reviewName: review.reviewName,
        comment,
      });
      setPublishedIds((prev) => ({ ...prev, [review.id]: true }));
      setReplies((prev) => {
        const next = { ...prev };
        delete next[review.id];
        return next;
      });
    } catch (err) {
      setErrorById((prev) => ({
        ...prev,
        [review.id]:
          err instanceof Error ? err.message : 'Erreur lors de la publication sur Google.',
      }));
    } finally {
      setPublishingId(null);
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

  const handleLoadMore = async () => {
    if (!nextToken || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await fetchReviewsPage(sort, filter, nextToken);
      setExtraReviews((prev) => {
        const seen = new Set([
          ...(data?.reviews ?? []).map((r) => r.id),
          ...prev.map((r) => r.id),
        ]);
        const fresh = page.reviews.filter((r) => !seen.has(r.id));
        return [...prev, ...fresh];
      });
      setNextToken(page.nextPageToken);
      setVisibleCount((prev) => prev + LOAD_MORE_REVIEWS_STEP);
    } catch {
      // ignore pagination error silently
    } finally {
      setLoadingMore(false);
    }
  };

  const combinedReviews = data ? [...data.reviews, ...extraReviews] : [];
  const visibleReviews = compact
    ? combinedReviews.slice(0, 2)
    : combinedReviews.slice(0, visibleCount);
  const hiddenLocalCount = compact
    ? 0
    : Math.max(0, combinedReviews.length - visibleReviews.length);
  const canShowMore = !compact && (hiddenLocalCount > 0 || Boolean(nextToken));
  const canCollapse =
    !compact &&
    visibleCount > INITIAL_VISIBLE_REVIEWS &&
    combinedReviews.length > INITIAL_VISIBLE_REVIEWS;
  const isGbpApi = data?.source === 'gbp';
  const isPlacesFallback = data?.source === 'places';

  const handleShowMore = async () => {
    if (hiddenLocalCount > 0) {
      setVisibleCount((prev) => prev + LOAD_MORE_REVIEWS_STEP);
      return;
    }
    await handleLoadMore();
  };

  return (
    <Card
      title="Avis Google Business Profile"
      subtitle={
        data
          ? `${data.placeName} · ${formatNumber(data.totalReviews)} avis au total${
              isGbpApi ? ' · GBP API' : isPlacesFallback ? ' · Places (top 5)' : ''
            }`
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
              {data.configured
                ? `${data.rating.toFixed(1)} ★`
                : `Aperçu · ${data.rating.toFixed(1)} ★`}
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
          {/* Status / Error Banners */}
          {!data.configured && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/60 dark:text-amber-200">
              {data.error ? (
                <>
                  <strong>Erreur API Google</strong> : {data.error}
                </>
              ) : (
                <>
                  Mode aperçu — Ajouter{' '}
                  <code className="font-mono font-semibold">GBP_OAUTH_REFRESH_TOKEN</code>{' '}
                  (API Google Business Profile complète) ou{' '}
                  <code className="font-mono font-semibold">GBP_PLACE_ID</code> dans Vercel.
                </>
              )}
            </div>
          )}

          {isPlacesFallback && !compact && (
            <div className="rounded-xl border border-sand bg-ivory-surface px-3.5 py-2 text-[11px] leading-relaxed text-slate-600 dark:border-midnight-border dark:bg-midnight-elevated dark:text-slate-300">
              {data.error ? (
                <p className="mb-1 text-amber-800 dark:text-amber-300">
                  <strong>Bascule Places API</strong> — {data.error}
                </p>
              ) : null}
              Connecté via <strong>Places API</strong> (limité aux 5 avis les plus pertinents).
              Ajoutez <code className="font-mono font-semibold">GBP_OAUTH_REFRESH_TOKEN</code>{' '}
              dans Vercel pour charger tous les avis, les vrais plus récents/mauvais et publier les
              réponses.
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

          {/* Sort & Filter Controls (full view only) */}
          {!compact && onSortChange && onFilterChange && (
            <div className="flex flex-col gap-2 rounded-xl border border-sand bg-ivory-surface/60 p-2.5 dark:border-midnight-border dark:bg-midnight-elevated/50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="mr-1 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <ArrowDownUp className="h-3 w-3" />
                    Tri
                  </span>
                  {SORT_OPTIONS.map((opt) => {
                    const active = sort === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onSortChange(opt.id)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                          active
                            ? 'bg-navy text-white shadow-sm dark:bg-champagne dark:text-midnight-canvas'
                            : 'border border-sand bg-white text-slate-700 hover:border-champagne hover:text-navy dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-200 dark:hover:border-champagne/60'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                {isFetching && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-champagne-dark dark:text-champagne-light" />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-1 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <Filter className="h-3 w-3" />
                  Filtre
                </span>
                {FILTER_OPTIONS.filter((opt) => !opt.gbpOnly || !isPlacesFallback).map((opt) => {
                  const active = filter === opt.id;
                  const count =
                    opt.id === 'low'
                      ? data.lowRatingCount
                      : opt.id === 'unreplied'
                        ? data.unrepliedCount
                        : null;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onFilterChange(opt.id)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                        active
                          ? 'bg-navy text-white shadow-sm dark:bg-champagne dark:text-midnight-canvas'
                          : 'border border-sand bg-white text-slate-700 hover:border-champagne hover:text-navy dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-200 dark:hover:border-champagne/60'
                      }`}
                    >
                      {opt.label}
                      {count !== null && count > 0 && (
                        <span
                          className={`rounded-full px-1.5 text-[10px] tabular-nums ${
                            active
                              ? 'bg-white/20 text-white dark:bg-midnight-canvas/20 dark:text-midnight-canvas'
                              : opt.id === 'low'
                                ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                                : 'bg-ivory-deep text-slate-700 dark:bg-midnight-elevated dark:text-slate-300'
                          }`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sand-subtle pt-2 dark:border-midnight-border">
                <AiModelSelect
                  name="reviews-ai-model"
                  label="Modèle IA"
                  value={reviewModel}
                  onChange={setReviewModel}
                  disabled={loadingId !== null}
                />
                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  Free Tier · {activeOption.hint}
                </span>
              </div>
            </div>
          )}

          {/* Reviews List */}
          {visibleReviews.length === 0 ? (
            <div className="rounded-xl border border-dashed border-sand px-4 py-6 text-center text-xs text-slate-500 dark:border-midnight-border dark:text-slate-400">
              Aucun avis ne correspond à ce filtre dans ce lot.
              {nextToken && (
                <div className="mt-2.5">
                  <button
                    type="button"
                    onClick={() => void handleLoadMore()}
                    disabled={loadingMore}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sand bg-white px-3 py-1.5 text-[11px] font-semibold text-navy transition hover:border-champagne dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-100"
                  >
                    {loadingMore ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                    Explorer la page suivante
                  </button>
                </div>
              )}
            </div>
          ) : (
            <ul className="space-y-2.5">
              {visibleReviews.map((review) => {
                const draft = replies[review.id];
                const draftModel = replyModels[review.id];
                const inviteContact = inviteContactById[review.id] ?? false;
                const draftInviteContact = replyInviteContactById[review.id];
                const isDrafting = loadingId === review.id;
                const isPublishing = publishingId === review.id;
                const wasPublished = publishedIds[review.id];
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
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-navy dark:text-white">
                          {review.author}
                        </span>
                        <StarRow rating={review.rating} />
                        {review.needsAttention && <Badge variant="rose">À traiter</Badge>}
                        {(review.reply || wasPublished) && (
                          <Badge variant="emerald">
                            <CheckCircle2 className="h-3 w-3" />
                            Répondu
                          </Badge>
                        )}
                      </div>
                      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                        {review.relativeTime}
                      </span>
                    </div>

                    {review.text && (
                      <p className="mt-1.5 whitespace-pre-line leading-relaxed text-slate-700 dark:text-slate-200">
                        {review.text}
                      </p>
                    )}

                    {/* Existing owner reply from GBP */}
                    {review.reply && !compact && (
                      <div className="mt-2.5 rounded-lg border border-emerald-200/80 bg-emerald-50/50 px-3 py-2 text-[11px] text-slate-700 dark:border-emerald-900/60 dark:bg-emerald-950/25 dark:text-slate-200">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                          Réponse du propriétaire
                        </span>
                        <p className="mt-1 leading-relaxed">{review.reply.comment}</p>
                      </div>
                    )}

                    {!compact && (
                      <div className="mt-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleDraftReply(review)}
                            disabled={isDrafting || isPublishing}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-sand bg-white px-2.5 py-1.5 text-[11px] font-semibold text-navy transition hover:border-champagne hover:bg-champagne-soft/50 disabled:opacity-50 dark:border-midnight-border-strong dark:bg-midnight-card dark:text-champagne-light dark:hover:border-champagne/60"
                          >
                            {isDrafting ? (
                              <>
                                <Loader2 className="h-3 w-3 animate-spin" />
                                Rédaction ({activeOption.shortLabel})...
                              </>
                            ) : (
                              <>
                                <Sparkles className="h-3 w-3 text-champagne-dark dark:text-champagne-light" />
                                {draft
                                  ? 'Régénérer la réponse IA'
                                  : review.reply
                                    ? 'Modifier la réponse avec l’IA'
                                    : 'Brouillon de réponse IA'}
                              </>
                            )}
                          </button>

                          <label
                            className={`inline-flex cursor-pointer select-none items-center gap-2 rounded-lg border border-sand bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition hover:border-champagne dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-200 dark:hover:border-champagne/60 ${
                              isDrafting || isPublishing ? 'cursor-not-allowed opacity-50' : ''
                            }`}
                          >
                            <input
                              type="checkbox"
                              role="switch"
                              checked={inviteContact}
                              disabled={isDrafting || isPublishing}
                              onChange={(e) =>
                                setInviteContactById((prev) => ({
                                  ...prev,
                                  [review.id]: e.target.checked,
                                }))
                              }
                              aria-label="Inviter le client à nous contacter"
                              className="peer sr-only"
                            />
                            <span
                              aria-hidden="true"
                              className="relative inline-flex h-4 w-7 shrink-0 items-center rounded-full bg-sand-strong transition-colors peer-checked:bg-navy peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-champagne peer-focus-visible:ring-offset-1 dark:bg-slate-600 dark:peer-checked:bg-champagne dark:peer-focus-visible:ring-offset-midnight-card"
                            >
                              <span
                                className={`inline-block h-3 w-3 rounded-full bg-white shadow-sm transition-transform dark:bg-midnight-canvas ${
                                  inviteContact ? 'translate-x-3.5' : 'translate-x-0.5'
                                }`}
                              />
                            </span>
                            <span>Inviter à contacter</span>
                          </label>
                        </div>

                        {errMsg && (
                          <p className="mt-1.5 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                            {errMsg}
                          </p>
                        )}

                        {draft && (
                          <div
                            className={`mt-2.5 rounded-xl border border-champagne/55 bg-champagne-soft/60 p-3 dark:border-champagne/35 dark:bg-midnight-card ${
                              errMsg ? 'opacity-75' : ''
                            }`}
                          >
                            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-champagne-dark dark:text-champagne-light">
                                  Brouillon de réponse IA
                                </span>
                                {errMsg && (
                                  <Badge variant="amber">Tentative précédente</Badge>
                                )}
                                {draftModel && (
                                  <Badge variant="neutral">
                                    {getGeminiModelLabel(draftModel)}
                                  </Badge>
                                )}
                                {draftInviteContact !== undefined && (
                                  <Badge variant={draftInviteContact ? 'champagne' : 'neutral'}>
                                    {draftInviteContact ? 'Avec contact' : 'Sans contact'}
                                  </Badge>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5">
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
                                {isGbpApi && review.reviewName && (
                                  <button
                                    type="button"
                                    onClick={() => void handlePublishReply(review)}
                                    disabled={isPublishing}
                                    className="inline-flex items-center gap-1 rounded-md bg-navy px-2.5 py-0.5 text-[11px] font-semibold text-white transition hover:bg-navy/90 disabled:opacity-50 dark:bg-champagne dark:text-midnight-canvas dark:hover:bg-champagne-light"
                                  >
                                    {isPublishing ? (
                                      <>
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                        Publication...
                                      </>
                                    ) : (
                                      <>
                                        <Send className="h-3 w-3" />
                                        Publier sur Google
                                      </>
                                    )}
                                  </button>
                                )}
                              </div>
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
          )}

          {/* Pagination & Expand / Collapse */}
          {!compact && (canShowMore || canCollapse) && visibleReviews.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {canShowMore && (
                <button
                  type="button"
                  onClick={() => void handleShowMore()}
                  disabled={loadingMore}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sand bg-white px-3 py-1.5 text-[11px] font-semibold text-navy transition hover:border-champagne hover:bg-champagne-soft/50 disabled:opacity-50 dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-100 dark:hover:border-champagne/60"
                >
                  {loadingMore ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Chargement...
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" />
                      {hiddenLocalCount > 0
                        ? `Afficher plus d’avis (${formatNumber(hiddenLocalCount)} autre${
                            hiddenLocalCount > 1 ? 's' : ''
                          }${nextToken ? '+' : ''})`
                        : 'Charger plus d’avis'}
                    </>
                  )}
                </button>
              )}
              {canCollapse && (
                <button
                  type="button"
                  onClick={() => setVisibleCount(INITIAL_VISIBLE_REVIEWS)}
                  className="inline-flex items-center gap-1 rounded-lg border border-sand bg-ivory-surface px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:border-sand-strong hover:text-navy dark:border-midnight-border dark:bg-midnight-elevated dark:text-slate-300 dark:hover:text-white"
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                  Réduire
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
