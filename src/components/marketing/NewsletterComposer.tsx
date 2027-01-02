import { useId, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  FilePlus2,
  Loader2,
  Monitor,
  Send,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { AiModelSelect } from '../ui/AiModelSelect';
import { Badge } from '../ui/Badge';
import {
  useCreateCcDraft,
  useGenerateNewsletterDraft,
  useSendCcTestEmail,
} from '../../hooks/useDashboardData';
import type {
  CreateCcDraftResponse,
  GeminiModelId,
  NewsletterContentType,
  NewsletterDraftResponse,
} from '../../lib/types';

interface NewsletterComposerProps {
  ccConnected: boolean;
  defaultFromEmail?: string | null;
}

const CONTENT_TYPES: Array<{ id: NewsletterContentType; label: string; placeholder: string }> = [
  {
    id: 'article',
    label: 'Article',
    placeholder: 'https://www.bleuprovencenaples.com/journal/...',
  },
  {
    id: 'event',
    label: 'Événement',
    placeholder: 'https://www.bleuprovencenaples.com/events/...',
  },
  {
    id: 'recipe',
    label: 'Recette',
    placeholder: 'https://www.bleuprovencenaples.com/recipes/...',
  },
  {
    id: 'chef_special',
    label: 'Chef Special',
    placeholder: 'https://www.bleuprovencenaples.com/menu',
  },
  {
    id: 'wine_tasting',
    label: 'Wine Tasting',
    placeholder: 'https://www.bleuprovencenaples.com/events/...',
  },
  {
    id: 'music_event',
    label: 'Événement musical',
    placeholder: 'https://www.bleuprovencenaples.com/events/...',
  },
  {
    id: 'holiday_event',
    label: 'Fêtes & Holidays',
    placeholder: 'https://www.bleuprovencenaples.com/events/...',
  },
  {
    id: 'misc',
    label: 'Divers',
    placeholder: 'https://www.bleuprovencenaples.com/...',
  },
];

export function NewsletterComposer({ ccConnected, defaultFromEmail }: NewsletterComposerProps) {
  const urlInputId = useId();
  const titleInputId = useId();
  const subjectInputId = useId();
  const preheaderInputId = useId();
  const testEmailInputId = useId();

  const [isOpen, setIsOpen] = useState(false);
  const [contentType, setContentType] = useState<NewsletterContentType>('article');
  const [url, setUrl] = useState('');
  const [manualTitle, setManualTitle] = useState('');
  const [manualSummary, setManualSummary] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [model, setModel] = useState<GeminiModelId>('auto');
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('desktop');

  const [draft, setDraft] = useState<NewsletterDraftResponse | null>(null);
  const [subject, setSubject] = useState('');
  const [preheader, setPreheader] = useState('');
  const [copiedHtml, setCopiedHtml] = useState(false);
  const [savedCcDraft, setSavedCcDraft] = useState<CreateCcDraftResponse | null>(null);
  const [testEmail, setTestEmail] = useState(defaultFromEmail ?? '');
  const [testSentOk, setTestSentOk] = useState(false);

  const generateDraft = useGenerateNewsletterDraft();
  const createCcDraft = useCreateCcDraft();
  const sendTestEmail = useSendCcTestEmail();

  const activeType = CONTENT_TYPES.find((t) => t.id === contentType) ?? CONTENT_TYPES[0];

  const handleGenerate = async () => {
    setSavedCcDraft(null);
    setTestSentOk(false);
    const result = await generateDraft.mutateAsync({
      contentType,
      url: url.trim() || undefined,
      title: manualTitle.trim() || undefined,
      summary: manualSummary.trim() || undefined,
      eventDate: eventDate.trim() || undefined,
      model,
    });
    setDraft(result);
    setSubject(result.subject);
    setPreheader(result.preheader);
  };

  const handleCopyHtml = async () => {
    if (!draft?.html) return;
    await navigator.clipboard.writeText(draft.html);
    setCopiedHtml(true);
    setTimeout(() => setCopiedHtml(false), 2000);
  };

  const handleSaveToCc = async () => {
    if (!draft) return;
    setTestSentOk(false);
    const created = await createCcDraft.mutateAsync({
      name: `${activeType.label} — ${draft.headline}`.slice(0, 80),
      subject: subject.trim() || draft.subject,
      preheader: preheader.trim() || draft.preheader,
      htmlContent: draft.html,
    });
    setSavedCcDraft(created);
  };

  const handleSendTest = async () => {
    if (!savedCcDraft || !testEmail.trim()) return;
    setTestSentOk(false);
    await sendTestEmail.mutateAsync({
      campaignActivityId: savedCcDraft.campaignActivityId,
      recipients: [testEmail.trim()],
    });
    setTestSentOk(true);
  };

  return (
    <div className="rounded-xl border border-champagne/45 bg-ivory-surface/75 p-3.5 dark:border-champagne/30 dark:bg-midnight-elevated/60">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-champagne-dark dark:text-champagne-light" aria-hidden="true" />
          <div>
            <p className="text-xs font-semibold text-navy dark:text-white">
              Compositeur URL → Brouillon Newsletter
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              Collez un article, événement ou recette de bleuprovencenaples.com
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-sand bg-white px-2.5 py-1.5 text-[11px] font-semibold text-navy transition hover:border-champagne hover:bg-champagne-soft/40 dark:border-midnight-border-strong dark:bg-midnight-card dark:text-champagne-light"
        >
          <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
          {isOpen ? 'Masquer' : 'Nouveau brouillon'}
        </button>
      </div>

      {isOpen && (
        <div className="mt-3.5 space-y-3 border-t border-sand-subtle pt-3.5 dark:border-midnight-border">
          {/* Type pills + AI model */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Type de contenu">
              {CONTENT_TYPES.map((type) => {
                const active = type.id === contentType;
                return (
                  <button
                    key={type.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setContentType(type.id)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                      active
                        ? 'bg-navy text-white shadow-sm dark:bg-champagne dark:text-midnight-canvas'
                        : 'border border-sand bg-white text-slate-700 hover:border-champagne dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-200'
                    }`}
                  >
                    {type.label}
                  </button>
                );
              })}
            </div>
            <AiModelSelect
              name="newsletter-model"
              value={model}
              onChange={setModel}
              compact
            />
          </div>

          {/* URL input */}
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="flex-1">
              <label htmlFor={urlInputId} className="sr-only">
                URL de l’article, événement ou recette
              </label>
              <input
                id={urlInputId}
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder={activeType.placeholder}
                className="w-full rounded-lg border border-sand bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus-visible:border-navy focus-visible:outline-none dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-100"
              />
            </div>
            <button
              type="button"
              onClick={() => void handleGenerate()}
              disabled={generateDraft.isPending || (!url.trim() && !manualTitle.trim() && !manualSummary.trim())}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-navy px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-navy-light disabled:opacity-50 dark:bg-champagne dark:text-midnight-canvas"
            >
              {generateDraft.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Générer l’aperçu
            </button>
          </div>

          {/* Optional manual fallback / event date */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <label htmlFor={titleInputId} className="sr-only">
                Titre (optionnel)
              </label>
              <input
                id={titleInputId}
                type="text"
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                placeholder="Titre (optionnel si URL fournie)"
                className="w-full rounded-lg border border-sand bg-white px-3 py-1.5 text-[11px] text-slate-800 placeholder:text-slate-400 focus-visible:border-navy focus-visible:outline-none dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-100"
              />
            </div>
            <input
              type="text"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              placeholder={
                contentType === 'event' ||
                contentType === 'wine_tasting' ||
                contentType === 'music_event' ||
                contentType === 'holiday_event'
                  ? 'Date de l’événement (ex. Jan 24 · 6:30 PM)'
                  : 'Date / mention courte (optionnel)'
              }
              className="w-full rounded-lg border border-sand bg-white px-3 py-1.5 text-[11px] text-slate-800 placeholder:text-slate-400 focus-visible:border-navy focus-visible:outline-none dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-100"
            />
          </div>
          <textarea
            rows={2}
            value={manualSummary}
            onChange={(e) => setManualSummary(e.target.value)}
            placeholder="Notes ou résumé additionnel pour guider l’IA (optionnel)…"
            className="w-full rounded-lg border border-sand bg-white px-3 py-1.5 text-[11px] text-slate-800 placeholder:text-slate-400 focus-visible:border-navy focus-visible:outline-none dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-100"
          />

          {generateDraft.isError && (
            <p className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-[11px] text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200">
              {generateDraft.error instanceof Error
                ? generateDraft.error.message
                : 'Erreur lors de la génération.'}
            </p>
          )}

          {/* Preview & Actions */}
          {draft && (
            <div className="space-y-3 border-t border-sand-subtle pt-3 dark:border-midnight-border">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor={subjectInputId}
                    className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                  >
                    Objet de l’email
                  </label>
                  <input
                    id={subjectInputId}
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full rounded-lg border border-sand bg-white px-2.5 py-1.5 text-xs font-medium text-navy dark:border-midnight-border-strong dark:bg-midnight-card dark:text-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor={preheaderInputId}
                    className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
                  >
                    Pré-en-tête
                  </label>
                  <input
                    id={preheaderInputId}
                    type="text"
                    value={preheader}
                    onChange={(e) => setPreheader(e.target.value)}
                    className="w-full rounded-lg border border-sand bg-white px-2.5 py-1.5 text-xs text-slate-800 dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Aperçu HTML</span>
                  <Badge variant="neutral">{draft.model}</Badge>
                </div>
                <div className="flex items-center gap-1 rounded-lg border border-sand bg-white p-0.5 dark:border-midnight-border-strong dark:bg-midnight-card">
                  <button
                    type="button"
                    onClick={() => setPreviewMode('desktop')}
                    aria-label="Aperçu desktop"
                    className={`rounded p-1 ${
                      previewMode === 'desktop'
                        ? 'bg-navy text-white dark:bg-champagne dark:text-midnight-canvas'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <Monitor className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('mobile')}
                    aria-label="Aperçu mobile"
                    className={`rounded p-1 ${
                      previewMode === 'mobile'
                        ? 'bg-navy text-white dark:bg-champagne dark:text-midnight-canvas'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex justify-center rounded-xl border border-sand bg-[#F4EFE6] p-2 dark:border-midnight-border">
                <iframe
                  title="Aperçu email Bleu Provence"
                  sandbox=""
                  srcDoc={draft.html}
                  className={`h-[420px] rounded bg-white shadow-sm transition-all ${
                    previewMode === 'mobile' ? 'w-[375px]' : 'w-full'
                  }`}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyHtml()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sand bg-white px-3 py-1.5 text-[11px] font-semibold text-navy transition hover:border-champagne dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-100"
                >
                  {copiedHtml ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {copiedHtml ? 'HTML copié' : 'Copier le HTML'}
                </button>

                <button
                  type="button"
                  onClick={() => void handleSaveToCc()}
                  disabled={!ccConnected || createCcDraft.isPending}
                  title={
                    ccConnected
                      ? 'Enregistrer en brouillon dans Constant Contact'
                      : 'Connectez d’abord Constant Contact en OAuth'
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-navy px-3.5 py-1.5 text-[11px] font-semibold text-white shadow-sm transition hover:bg-navy-light disabled:opacity-50 dark:bg-champagne dark:text-midnight-canvas"
                >
                  {createCcDraft.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Enregistrer en brouillon CC
                </button>
              </div>

              {createCcDraft.isError && (
                <p className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-[11px] text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200">
                  {createCcDraft.error instanceof Error
                    ? createCcDraft.error.message
                    : 'Erreur lors de la création du brouillon.'}
                </p>
              )}

              {savedCcDraft && (
                <div className="space-y-2 rounded-xl border border-emerald-300 bg-emerald-50/80 p-3 text-xs text-emerald-950 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-100">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">
                      ✓ Brouillon enregistré dans Constant Contact
                    </span>
                    <a
                      href={savedCcDraft.editUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold underline underline-offset-2"
                    >
                      Ouvrir dans CC
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <label htmlFor={testEmailInputId} className="sr-only">
                      Email de test
                    </label>
                    <input
                      id={testEmailInputId}
                      type="email"
                      value={testEmail}
                      onChange={(e) => setTestEmail(e.target.value)}
                      placeholder="votre@email.com pour un envoi de test"
                      className="flex-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-[11px] text-slate-900 dark:border-emerald-800 dark:bg-midnight-card dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSendTest()}
                      disabled={sendTestEmail.isPending || !testEmail.trim()}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      {sendTestEmail.isPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      Envoyer un test
                    </button>
                  </div>
                  {testSentOk && (
                    <p className="text-[11px] font-medium">
                      Email de test envoyé à {testEmail}.
                    </p>
                  )}
                  {sendTestEmail.isError && (
                    <p className="text-[11px] text-rose-700 dark:text-rose-300">
                      {sendTestEmail.error instanceof Error
                        ? sendTestEmail.error.message
                        : 'Erreur lors de l’envoi du test.'}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
