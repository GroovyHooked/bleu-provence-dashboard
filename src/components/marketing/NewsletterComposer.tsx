import { useEffect, useId, useMemo, useState } from 'react';
import {
  Award,
  CalendarDays,
  Check,
  ChefHat,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FilePlus2,
  FileText,
  Globe,
  Image as ImageIcon,
  Loader2,
  Mail,
  Monitor,
  Music,
  Newspaper,
  PenLine,
  Plus,
  RotateCcw,
  Send,
  Smartphone,
  Sparkles,
  Trash2,
  UtensilsCrossed,
  Wine,
  X,
} from 'lucide-react';
import { renderBleuProvenceNewsletterHtmlPure } from '../../../api/_lib/newsletter-html';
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

const CONTENT_TYPES: Array<{
  id: NewsletterContentType;
  label: string;
  eyebrow: string;
  placeholder: string;
  defaultCta: string;
  icon: typeof Newspaper;
}> = [
  {
    id: 'article',
    label: 'Article',
    eyebrow: 'Journal & Stories',
    placeholder: 'https://www.bleuprovencenaples.com/journal/...',
    defaultCta: 'Read the Story',
    icon: Newspaper,
  },
  {
    id: 'event',
    label: 'Événement',
    eyebrow: 'Upcoming Event',
    placeholder: 'https://www.bleuprovencenaples.com/events/...',
    defaultCta: 'View Event Details',
    icon: CalendarDays,
  },
  {
    id: 'recipe',
    label: 'Recette',
    eyebrow: 'From Chef’s Kitchen',
    placeholder: 'https://www.bleuprovencenaples.com/recipes/...',
    defaultCta: 'Get the Recipe',
    icon: UtensilsCrossed,
  },
  {
    id: 'chef_special',
    label: 'Chef Special',
    eyebrow: 'Chef’s Special',
    placeholder: 'https://www.bleuprovencenaples.com/menu',
    defaultCta: 'View the Menu & Reserve',
    icon: ChefHat,
  },
  {
    id: 'wine_tasting',
    label: 'Wine Tasting',
    eyebrow: 'Wine Tasting',
    placeholder: 'https://www.bleuprovencenaples.com/events/...',
    defaultCta: 'Reserve Your Tasting',
    icon: Wine,
  },
  {
    id: 'music_event',
    label: 'Musique Live',
    eyebrow: 'Live Music',
    placeholder: 'https://www.bleuprovencenaples.com/events/...',
    defaultCta: 'Reserve Your Table',
    icon: Music,
  },
  {
    id: 'holiday_event',
    label: 'Fêtes & Holidays',
    eyebrow: 'Holiday Celebration',
    placeholder: 'https://www.bleuprovencenaples.com/events/...',
    defaultCta: 'Reserve for the Celebration',
    icon: Sparkles,
  },
  {
    id: 'press',
    label: 'Presse',
    eyebrow: 'In the Press',
    placeholder: 'https://...',
    defaultCta: 'Read the Feature',
    icon: Award,
  },
  {
    id: 'misc',
    label: 'Divers',
    eyebrow: 'From Bleu Provence',
    placeholder: 'https://www.bleuprovencenaples.com/...',
    defaultCta: 'Discover More',
    icon: FileText,
  },
];

function extractLogoUrlFromHtml(html: string): string | null {
  const match = html.match(/<img[^>]+alt="Bleu Provence"[^>]+src="([^"]+)"/i);
  if (match?.[1]) return match[1];
  const altMatch = html.match(/<img[^>]+src="([^"]+)"[^>]+alt="Bleu Provence"/i);
  return altMatch?.[1] ?? null;
}

export function NewsletterComposer({ ccConnected, defaultFromEmail }: NewsletterComposerProps) {
  const urlInputId = useId();
  const titleInputId = useId();
  const imageInputId = useId();
  const campaignNameId = useId();
  const subjectInputId = useId();
  const preheaderInputId = useId();
  const eyebrowInputId = useId();
  const headlineInputId = useId();
  const editDateInputId = useId();
  const editImageInputId = useId();
  const ctaLabelInputId = useId();
  const ctaUrlInputId = useId();
  const testEmailInputId = useId();

  // Brief state
  const [editorTab, setEditorTab] = useState<'brief' | 'edit'>('brief');
  const [contentType, setContentType] = useState<NewsletterContentType>('article');
  const [url, setUrl] = useState('');
  const [manualTitle, setManualTitle] = useState('');
  const [manualSummary, setManualSummary] = useState('');
  const [manualImageUrl, setManualImageUrl] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [model, setModel] = useState<GeminiModelId>('auto');

  // Preview state
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile' | 'code'>('desktop');

  // Editable draft fields
  const [hasDraft, setHasDraft] = useState(false);
  const [draftMeta, setDraftMeta] = useState<{
    model: string;
    generatedAt: string;
    logoUrl: string | null;
  } | null>(null);
  const [campaignName, setCampaignName] = useState('');
  const [subject, setSubject] = useState('');
  const [preheader, setPreheader] = useState('');
  const [eyebrow, setEyebrow] = useState('');
  const [headline, setHeadline] = useState('');
  const [draftEventDate, setDraftEventDate] = useState('');
  const [bodyParagraphs, setBodyParagraphs] = useState<string[]>([]);
  const [ctaLabel, setCtaLabel] = useState('');
  const [ctaUrl, setCtaUrl] = useState('');
  const [draftImageUrl, setDraftImageUrl] = useState('');

  // Export & CC state
  const [copiedHtml, setCopiedHtml] = useState(false);
  const [savedCcDraft, setSavedCcDraft] = useState<CreateCcDraftResponse | null>(null);
  const [lastSavedHtml, setLastSavedHtml] = useState<string | null>(null);
  const [testEmail, setTestEmail] = useState(defaultFromEmail ?? '');
  const [testPersonalMessage, setTestPersonalMessage] = useState('');
  const [testSentInfo, setTestSentInfo] = useState<{ recipients: string[]; at: string } | null>(
    null
  );

  useEffect(() => {
    if (defaultFromEmail && !testEmail) {
      setTestEmail(defaultFromEmail);
    }
  }, [defaultFromEmail, testEmail]);

  const generateDraft = useGenerateNewsletterDraft();
  const createCcDraft = useCreateCcDraft();
  const sendTestEmail = useSendCcTestEmail();

  const activeType = CONTENT_TYPES.find((t) => t.id === contentType) ?? CONTENT_TYPES[0];

  const liveHtml = useMemo(() => {
    if (!hasDraft) return '';
    const fallbackLogoUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/newsletter/bleu-provence-logo.png`
        : '/newsletter/bleu-provence-logo.png';

    return renderBleuProvenceNewsletterHtmlPure({
      contentType,
      eyebrow: eyebrow || activeType.eyebrow,
      headline: headline || 'News from Bleu Provence',
      preheader: preheader || headline || 'News from Bleu Provence',
      bodyParagraphs:
        bodyParagraphs.length > 0
          ? bodyParagraphs
          : ['Discover the latest from Bleu Provence in Naples, Florida.'],
      ctaLabel: ctaLabel || activeType.defaultCta,
      ctaUrl: ctaUrl || 'https://www.bleuprovencenaples.com',
      imageUrl: draftImageUrl.trim() || null,
      eventDate: draftEventDate.trim() || null,
      logoUrl: draftMeta?.logoUrl || fallbackLogoUrl,
    });
  }, [
    hasDraft,
    contentType,
    eyebrow,
    activeType.eyebrow,
    activeType.defaultCta,
    headline,
    preheader,
    bodyParagraphs,
    ctaLabel,
    ctaUrl,
    draftImageUrl,
    draftEventDate,
    draftMeta?.logoUrl,
  ]);

  const applyDraftResponse = (result: NewsletterDraftResponse) => {
    const typeInfo = CONTENT_TYPES.find((t) => t.id === result.contentType) ?? activeType;
    setHasDraft(true);
    setDraftMeta({
      model: result.model,
      generatedAt: result.generatedAt,
      logoUrl: extractLogoUrlFromHtml(result.html),
    });
    setCampaignName(`${typeInfo.label} — ${result.headline}`.slice(0, 80));
    setSubject(result.subject);
    setPreheader(result.preheader);
    setEyebrow(result.eyebrow);
    setHeadline(result.headline);
    setDraftEventDate(result.eventDate ?? '');
    setBodyParagraphs(
      result.bodyParagraphs.length > 0
        ? result.bodyParagraphs
        : ['Discover the latest from Bleu Provence in Naples, Florida.']
    );
    setCtaLabel(result.ctaLabel);
    setCtaUrl(result.ctaUrl);
    setDraftImageUrl(result.imageUrl ?? '');
    setEditorTab('edit');
  };

  const handleGenerate = async () => {
    setSavedCcDraft(null);
    setLastSavedHtml(null);
    setTestSentInfo(null);
    const result = await generateDraft.mutateAsync({
      contentType,
      url: url.trim() || undefined,
      title: manualTitle.trim() || undefined,
      summary: manualSummary.trim() || undefined,
      imageUrl: manualImageUrl.trim() || undefined,
      eventDate: eventDate.trim() || undefined,
      model,
    });
    applyDraftResponse(result);
  };

  const handleStartManualDraft = () => {
    setSavedCcDraft(null);
    setLastSavedHtml(null);
    setTestSentInfo(null);
    setHasDraft(true);
    setDraftMeta({
      model: 'Édition manuelle',
      generatedAt: new Date().toISOString(),
      logoUrl: null,
    });
    const baseTitle = manualTitle.trim() || 'An Evening at Bleu Provence';
    setCampaignName(`${activeType.label} — ${baseTitle}`.slice(0, 80));
    setSubject(baseTitle.slice(0, 60));
    setPreheader(manualSummary.trim().slice(0, 95) || 'Discover our latest culinary news in Crayton Cove.');
    setEyebrow(activeType.eyebrow);
    setHeadline(baseTitle);
    setDraftEventDate(eventDate.trim());
    setBodyParagraphs([
      manualSummary.trim() ||
        'Join us at Bleu Provence in Crayton Cove for an unforgettable taste of Provence, accompanied by selections from our Wine Spectator Grand Award cellar.',
    ]);
    setCtaLabel(activeType.defaultCta);
    setCtaUrl(url.trim() || 'https://www.bleuprovencenaples.com');
    setDraftImageUrl(manualImageUrl.trim());
    setEditorTab('edit');
  };

  const handleReset = () => {
    setUrl('');
    setManualTitle('');
    setManualSummary('');
    setManualImageUrl('');
    setEventDate('');
    setHasDraft(false);
    setDraftMeta(null);
    setSavedCcDraft(null);
    setLastSavedHtml(null);
    setTestSentInfo(null);
    setEditorTab('brief');
    setPreviewMode('desktop');
  };

  const handleCopyHtml = async () => {
    if (!liveHtml) return;
    await navigator.clipboard.writeText(liveHtml);
    setCopiedHtml(true);
    setTimeout(() => setCopiedHtml(false), 2000);
  };

  const handleDownloadHtml = () => {
    if (!liveHtml) return;
    const slug = (headline || 'bleu-provence-newsletter')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 48);
    const blob = new Blob([liveHtml], { type: 'text/html;charset=utf-8' });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = `${slug || 'newsletter'}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(objectUrl);
  };

  const handleSaveToCc = async () => {
    if (!hasDraft || !liveHtml) return;
    const saved = await createCcDraft.mutateAsync({
      campaignId: savedCcDraft?.campaignId,
      campaignActivityId: savedCcDraft?.campaignActivityId,
      name: (campaignName.trim() || `${activeType.label} — ${headline}`).slice(0, 80),
      subject: subject.trim() || headline.slice(0, 60),
      preheader: preheader.trim() || undefined,
      htmlContent: liveHtml,
    });
    setSavedCcDraft(saved);
    setLastSavedHtml(liveHtml);
  };

  const handleSendTest = async () => {
    if (!hasDraft || !liveHtml || !testEmail.trim()) return;
    setTestSentInfo(null);
    const recipients = testEmail
      .split(/[,;\s]+/)
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 5);
    if (recipients.length === 0) return;

    const result = await sendTestEmail.mutateAsync({
      campaignActivityId: savedCcDraft?.campaignActivityId,
      subject: subject.trim() || headline.slice(0, 60) || 'Bleu Provence Newsletter',
      preheader: preheader.trim() || undefined,
      htmlContent: liveHtml,
      recipients,
      personalMessage: testPersonalMessage.trim() || undefined,
    });
    if (savedCcDraft) {
      setLastSavedHtml(liveHtml);
    }
    const nowTime = new Intl.DateTimeFormat('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date());
    setTestSentInfo({ recipients: result.recipients, at: nowTime });
  };

  const updateParagraph = (index: number, value: string) => {
    setBodyParagraphs((prev) => prev.map((item, i) => (i === index ? value : item)));
  };

  const addParagraph = () => {
    setBodyParagraphs((prev) => [...prev, '']);
  };

  const removeParagraph = (index: number) => {
    setBodyParagraphs((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  };

  const subjectLength = subject.length;
  const preheaderLength = preheader.length;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* LEFT COLUMN: Brief & Live Content Editor */}
      <div className="flex flex-col rounded-2xl border border-sand bg-white shadow-sm dark:border-midnight-border dark:bg-midnight-card lg:col-span-5">
        {/* Step Switcher Header */}
        <div className="flex items-center justify-between gap-2 border-b border-sand-subtle px-4 py-3 dark:border-midnight-border">
          <div className="inline-flex rounded-xl border border-sand bg-ivory-surface p-0.5 dark:border-midnight-border-strong dark:bg-midnight-elevated">
            <button
              type="button"
              onClick={() => setEditorTab('brief')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                editorTab === 'brief'
                  ? 'bg-navy text-white shadow-xs dark:bg-champagne dark:text-midnight-canvas'
                  : 'text-slate-600 hover:text-navy dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              1. Brief &amp; IA
            </button>
            <button
              type="button"
              onClick={() => setEditorTab('edit')}
              disabled={!hasDraft}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                editorTab === 'edit'
                  ? 'bg-navy text-white shadow-xs dark:bg-champagne dark:text-midnight-canvas'
                  : 'text-slate-600 hover:text-navy dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
              2. Éditer
              {hasDraft && (
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
              )}
            </button>
          </div>

          {hasDraft && (
            <button
              type="button"
              onClick={handleReset}
              title="Réinitialiser le studio"
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-500 transition hover:bg-ivory-surface hover:text-navy dark:text-slate-400 dark:hover:bg-midnight-elevated dark:hover:text-white"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Nouveau
            </button>
          )}
        </div>

        {/* Panel Body */}
        <div className="flex-1 p-4 sm:p-5">
          {editorTab === 'brief' ? (
            <div className="space-y-4">
              {/* Content Type Visual Grid */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-navy/75 dark:text-slate-300">
                    Type de newsletter
                  </span>
                  <AiModelSelect
                    name="newsletter-studio-model"
                    value={model}
                    onChange={setModel}
                    compact
                  />
                </div>
                <div
                  className="grid grid-cols-3 gap-1.5"
                  role="group"
                  aria-label="Type de contenu"
                >
                  {CONTENT_TYPES.map((type) => {
                    const Icon = type.icon;
                    const active = type.id === contentType;
                    return (
                      <button
                        key={type.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setContentType(type.id)}
                        className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-left text-[11px] font-semibold transition ${
                          active
                            ? 'border-navy bg-navy text-white shadow-xs dark:border-champagne dark:bg-champagne dark:text-midnight-canvas'
                            : 'border-sand bg-ivory-surface/70 text-slate-700 hover:border-champagne hover:bg-white dark:border-midnight-border-strong dark:bg-midnight-elevated/60 dark:text-slate-200 dark:hover:border-champagne/60'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0 opacity-85" aria-hidden="true" />
                        <span className="truncate">{type.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Source URL */}
              <div>
                <label
                  htmlFor={urlInputId}
                  className="mb-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-navy/75 dark:text-slate-300"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Globe className="h-3.5 w-3.5 text-champagne-dark dark:text-champagne-light" />
                    URL source (scraping auto)
                  </span>
                  <span className="text-[10px] font-medium normal-case text-slate-500 dark:text-slate-400">
                    Recommandé
                  </span>
                </label>
                <div className="relative">
                  <input
                    id={urlInputId}
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder={activeType.placeholder}
                    className="w-full rounded-xl border border-sand bg-ivory-surface/50 py-2.5 pl-3 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus-visible:border-navy focus-visible:bg-white focus-visible:outline-none dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-100 dark:focus-visible:border-champagne"
                  />
                  {url && (
                    <button
                      type="button"
                      onClick={() => setUrl('')}
                      aria-label="Effacer l’URL"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Title + Event Date */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor={titleInputId}
                    className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Titre <span className="font-normal text-slate-400">(optionnel)</span>
                  </label>
                  <input
                    id={titleInputId}
                    type="text"
                    value={manualTitle}
                    onChange={(e) => setManualTitle(e.target.value)}
                    placeholder="Si pas d’URL ou pour forcer"
                    className="w-full rounded-xl border border-sand bg-ivory-surface/50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus-visible:border-navy focus-visible:bg-white focus-visible:outline-none dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Date / mention <span className="font-normal text-slate-400">(optionnel)</span>
                  </label>
                  <input
                    type="text"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    placeholder="ex. Jan 24 · 6:30 PM"
                    className="w-full rounded-xl border border-sand bg-ivory-surface/50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus-visible:border-navy focus-visible:bg-white focus-visible:outline-none dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Optional Custom Hero Image */}
              <div>
                <label
                  htmlFor={imageInputId}
                  className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                >
                  <ImageIcon className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  Image principale <span className="font-normal text-slate-400">(optionnel — sinon og:image)</span>
                </label>
                <input
                  id={imageInputId}
                  type="url"
                  value={manualImageUrl}
                  onChange={(e) => setManualImageUrl(e.target.value)}
                  placeholder="https://files.constantcontact.com/..."
                  className="w-full rounded-xl border border-sand bg-ivory-surface/50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus-visible:border-navy focus-visible:bg-white focus-visible:outline-none dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-100"
                />
              </div>

              {/* Notes / Brief */}
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Notes éditoriales ou résumé pour l’IA{' '}
                  <span className="font-normal text-slate-400">(optionnel)</span>
                </label>
                <textarea
                  rows={3}
                  value={manualSummary}
                  onChange={(e) => setManualSummary(e.target.value)}
                  placeholder="Points clés à mettre en avant, menu spécial, prix, accord mets-vins, ton souhaité…"
                  className="w-full rounded-xl border border-sand bg-ivory-surface/50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus-visible:border-navy focus-visible:bg-white focus-visible:outline-none dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-100"
                />
              </div>

              {generateDraft.isError && (
                <p className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200">
                  {generateDraft.error instanceof Error
                    ? generateDraft.error.message
                    : 'Erreur lors de la génération.'}
                </p>
              )}

              {/* Primary Action Buttons */}
              <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                <button
                  type="button"
                  onClick={() => void handleGenerate()}
                  disabled={
                    generateDraft.isPending ||
                    (!url.trim() && !manualTitle.trim() && !manualSummary.trim())
                  }
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-navy-light disabled:cursor-not-allowed disabled:opacity-50 dark:bg-champagne dark:text-midnight-canvas dark:hover:bg-champagne-light"
                >
                  {generateDraft.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Génération en cours…
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      {hasDraft ? 'Régénérer avec l’IA' : 'Générer la newsletter'}
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleStartManualDraft}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-sand bg-white px-3.5 py-2.5 text-xs font-semibold text-navy transition hover:border-champagne hover:bg-ivory-surface dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-200"
                >
                  <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
                  Éditer à la main
                </button>
              </div>
            </div>
          ) : (
            /* STEP 2: LIVE CONTENT EDITOR */
            <div className="space-y-4">
              {/* Envelope Section */}
              <div className="space-y-2.5 rounded-xl border border-sand bg-ivory-surface/60 p-3 dark:border-midnight-border dark:bg-midnight-elevated/50">
                <p className="text-[10px] font-bold uppercase tracking-wider text-navy/75 dark:text-champagne-light">
                  Enveloppe Constant Contact
                </p>

                <div>
                  <label
                    htmlFor={campaignNameId}
                    className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Nom interne de la campagne
                  </label>
                  <input
                    id={campaignNameId}
                    type="text"
                    maxLength={80}
                    value={campaignName}
                    onChange={(e) => setCampaignName(e.target.value)}
                    className="w-full rounded-lg border border-sand bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-midnight-border-strong dark:bg-midnight-card dark:text-white"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label
                      htmlFor={subjectInputId}
                      className="text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Objet de l’email
                    </label>
                    <span
                      className={`tabular-nums text-[10px] font-semibold ${
                        subjectLength > 60
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {subjectLength} / 60
                    </span>
                  </div>
                  <input
                    id={subjectInputId}
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full rounded-lg border border-sand bg-white px-2.5 py-1.5 text-xs font-medium text-navy dark:border-midnight-border-strong dark:bg-midnight-card dark:text-white"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label
                      htmlFor={preheaderInputId}
                      className="text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Pré-en-tête (aperçu boîte de réception)
                    </label>
                    <span
                      className={`tabular-nums text-[10px] font-semibold ${
                        preheaderLength > 95
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {preheaderLength} / 95
                    </span>
                  </div>
                  <input
                    id={preheaderInputId}
                    type="text"
                    value={preheader}
                    onChange={(e) => setPreheader(e.target.value)}
                    className="w-full rounded-lg border border-sand bg-white px-2.5 py-1.5 text-xs text-slate-800 dark:border-midnight-border-strong dark:bg-midnight-card dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Editorial Content Section */}
              <div className="space-y-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-navy/75 dark:text-champagne-light">
                  Corps de l’email (aperçu temps réel)
                </p>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor={eyebrowInputId}
                      className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Surtitre (Eyebrow)
                    </label>
                    <input
                      id={eyebrowInputId}
                      type="text"
                      value={eyebrow}
                      onChange={(e) => setEyebrow(e.target.value)}
                      className="w-full rounded-lg border border-sand bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={editDateInputId}
                      className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Date / mention
                    </label>
                    <input
                      id={editDateInputId}
                      type="text"
                      value={draftEventDate}
                      onChange={(e) => setDraftEventDate(e.target.value)}
                      placeholder="Optionnel"
                      className="w-full rounded-lg border border-sand bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor={headlineInputId}
                    className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Titre principal
                  </label>
                  <input
                    id={headlineInputId}
                    type="text"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    className="w-full rounded-lg border border-sand bg-white px-2.5 py-1.5 font-serif text-sm font-medium text-navy dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor={editImageInputId}
                    className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                  >
                    URL de l’image principale
                  </label>
                  <input
                    id={editImageInputId}
                    type="url"
                    value={draftImageUrl}
                    onChange={(e) => setDraftImageUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-lg border border-sand bg-white px-2.5 py-1.5 text-xs text-slate-800 dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-100"
                  />
                </div>

                {/* Paragraphs */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Paragraphes ({bodyParagraphs.length})
                    </span>
                    <button
                      type="button"
                      onClick={addParagraph}
                      className="inline-flex items-center gap-1 rounded-lg border border-sand bg-white px-2 py-1 text-[11px] font-semibold text-navy transition hover:border-champagne dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-champagne-light"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      Ajouter
                    </button>
                  </div>
                  {bodyParagraphs.map((paragraph, idx) => (
                    <div key={idx} className="relative">
                      <textarea
                        rows={3}
                        value={paragraph}
                        onChange={(e) => updateParagraph(idx, e.target.value)}
                        className="w-full rounded-lg border border-sand bg-white py-2 pl-2.5 pr-8 text-xs leading-relaxed text-slate-800 focus-visible:border-navy focus-visible:outline-none dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-100"
                      />
                      {bodyParagraphs.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeParagraph(idx)}
                          aria-label={`Supprimer le paragraphe ${idx + 1}`}
                          className="absolute right-2 top-2 rounded p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {/* CTA Button */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor={ctaLabelInputId}
                      className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Texte du bouton CTA
                    </label>
                    <input
                      id={ctaLabelInputId}
                      type="text"
                      value={ctaLabel}
                      onChange={(e) => setCtaLabel(e.target.value)}
                      className="w-full rounded-lg border border-sand bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={ctaUrlInputId}
                      className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Lien du bouton CTA
                    </label>
                    <input
                      id={ctaUrlInputId}
                      type="url"
                      value={ctaUrl}
                      onChange={(e) => setCtaUrl(e.target.value)}
                      className="w-full rounded-lg border border-sand bg-white px-2.5 py-1.5 text-xs text-slate-800 dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* RIGHT COLUMN: Inbox Mockup + Live Preview + Export & Send */}
      <div className="flex flex-col rounded-2xl border border-sand bg-white shadow-sm dark:border-midnight-border dark:bg-midnight-card lg:col-span-7">
        {/* Preview Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sand-subtle px-4 py-3 dark:border-midnight-border">
          <div className="flex items-center gap-2">
            <Eye className="h-4 w-4 text-champagne-dark dark:text-champagne-light" aria-hidden="true" />
            <span className="text-xs font-semibold text-navy dark:text-white">
              Aperçu en direct
            </span>
            {draftMeta?.model && <Badge variant="neutral">{draftMeta.model}</Badge>}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Desktop / Mobile / Code switcher */}
            <div className="inline-flex items-center rounded-xl border border-sand bg-ivory-surface p-0.5 dark:border-midnight-border-strong dark:bg-midnight-elevated">
              <button
                type="button"
                onClick={() => setPreviewMode('desktop')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                  previewMode === 'desktop'
                    ? 'bg-navy text-white dark:bg-champagne dark:text-midnight-canvas'
                    : 'text-slate-600 hover:text-navy dark:text-slate-300'
                }`}
              >
                <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Desktop</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('mobile')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                  previewMode === 'mobile'
                    ? 'bg-navy text-white dark:bg-champagne dark:text-midnight-canvas'
                    : 'text-slate-600 hover:text-navy dark:text-slate-300'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Mobile</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('code')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                  previewMode === 'code'
                    ? 'bg-navy text-white dark:bg-champagne dark:text-midnight-canvas'
                    : 'text-slate-600 hover:text-navy dark:text-slate-300'
                }`}
              >
                <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">HTML</span>
              </button>
            </div>

            {hasDraft && (
              <>
                <button
                  type="button"
                  onClick={() => void handleCopyHtml()}
                  className="inline-flex items-center gap-1 rounded-lg border border-sand bg-white px-2.5 py-1.5 text-[11px] font-semibold text-navy transition hover:border-champagne dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-100"
                >
                  {copiedHtml ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {copiedHtml ? 'Copié' : 'Copier'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadHtml}
                  title="Télécharger le fichier HTML"
                  className="inline-flex items-center gap-1 rounded-lg border border-sand bg-white px-2.5 py-1.5 text-[11px] font-semibold text-navy transition hover:border-champagne dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-slate-100"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  .html
                </button>
              </>
            )}
          </div>
        </div>

        {/* Inbox Snippet Preview */}
        {hasDraft && (
          <div className="border-b border-sand-subtle bg-ivory-surface/70 px-4 py-2.5 dark:border-midnight-border dark:bg-midnight-elevated/50">
            <div className="flex items-center gap-3 text-xs">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy font-serif text-[11px] font-semibold text-champagne-light">
                BP
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-semibold text-navy dark:text-white">
                    Bleu Provence{' '}
                    {defaultFromEmail && (
                      <span className="font-normal text-slate-500 dark:text-slate-400">
                        &lt;{defaultFromEmail}&gt;
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-[10px] text-slate-400">Aperçu inbox</span>
                </div>
                <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {subject || '(Sans objet)'}
                </p>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {preheader || 'Pré-en-tête de l’email…'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Preview Stage */}
        <div className="flex-1 p-4">
          {!hasDraft ? (
            <div className="flex h-full min-h-[460px] flex-col items-center justify-center rounded-2xl border border-dashed border-sand-strong bg-ivory-surface/50 px-6 py-10 text-center dark:border-midnight-border-strong dark:bg-midnight-elevated/35">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-navy/10 text-navy dark:bg-champagne/15 dark:text-champagne-light">
                <Mail className="h-6 w-6" aria-hidden="true" />
              </div>
              <h3 className="font-serif text-lg font-semibold text-navy dark:text-white">
                Studio Newsletter Bleu Provence
              </h3>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                Collez une URL de bleuprovencenaples.com ou rédigez un brief à gauche. L’IA génère
                un email HTML prêt pour Constant Contact avec tous les blocs récurrents du restaurant.
              </p>

              <div className="mt-6 grid w-full max-w-lg grid-cols-1 gap-2.5 text-left sm:grid-cols-3">
                <div className="rounded-xl border border-sand bg-white p-3 dark:border-midnight-border dark:bg-midnight-card">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-champagne-dark dark:text-champagne-light">
                    Étape 1
                  </span>
                  <p className="mt-1 text-xs font-semibold text-navy dark:text-white">
                    Choisir &amp; générer
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    Type, URL ou notes éditoriales.
                  </p>
                </div>
                <div className="rounded-xl border border-sand bg-white p-3 dark:border-midnight-border dark:bg-midnight-card">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-champagne-dark dark:text-champagne-light">
                    Étape 2
                  </span>
                  <p className="mt-1 text-xs font-semibold text-navy dark:text-white">
                    Affiner en direct
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    Objet, textes, CTA, Desktop &amp; Mobile.
                  </p>
                </div>
                <div className="rounded-xl border border-sand bg-white p-3 dark:border-midnight-border dark:bg-midnight-card">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-champagne-dark dark:text-champagne-light">
                    Étape 3
                  </span>
                  <p className="mt-1 text-xs font-semibold text-navy dark:text-white">
                    Brouillon &amp; test
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    Envoi direct dans Constant Contact.
                  </p>
                </div>
              </div>
            </div>
          ) : previewMode === 'code' ? (
            <div className="h-[580px] overflow-auto rounded-xl border border-sand bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-slate-200 dark:border-midnight-border">
              <pre className="whitespace-pre-wrap break-all">{liveHtml}</pre>
            </div>
          ) : (
            <div className="flex justify-center rounded-xl border border-sand bg-[#F4EFE6] p-3 dark:border-midnight-border dark:bg-[#0F1A2B]">
              <iframe
                title="Aperçu email Bleu Provence"
                sandbox=""
                srcDoc={liveHtml}
                className={`h-[580px] rounded-lg bg-white shadow-md transition-all ${
                  previewMode === 'mobile'
                    ? 'w-[375px] ring-4 ring-slate-900/15 dark:ring-white/15'
                    : 'w-full'
                }`}
              />
            </div>
          )}
        </div>

        {/* Bottom Action Footer: Send Test (available before saving) + Save to Constant Contact */}
        {hasDraft && (
          <div className="space-y-3 border-t border-sand-subtle bg-ivory-surface/50 px-4 py-3.5 dark:border-midnight-border dark:bg-midnight-elevated/40">
            {/* Step A: Send Test Email (works before AND after saving a draft) */}
            <div className="space-y-2 rounded-xl border border-sand bg-white p-3 dark:border-midnight-border dark:bg-midnight-card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy dark:text-white">
                  <Send
                    className="h-3.5 w-3.5 text-champagne-dark dark:text-champagne-light"
                    aria-hidden="true"
                  />
                  Envoyer un email de test
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {savedCcDraft
                    ? 'Synchronise puis envoie le brouillon actuel'
                    : 'Disponible avant d’enregistrer le brouillon'}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  <label htmlFor={testEmailInputId} className="sr-only">
                    Adresse(s) email de test
                  </label>
                  <input
                    id={testEmailInputId}
                    type="text"
                    value={testEmail}
                    onChange={(e) => {
                      setTestEmail(e.target.value);
                      setTestSentInfo(null);
                    }}
                    placeholder="votre@email.com (jusqu’à 5, séparés par virgule)"
                    className="w-full rounded-lg border border-sand bg-ivory-surface/50 px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus-visible:border-navy focus-visible:bg-white focus-visible:outline-none dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-white"
                  />
                </div>
                <div className="sm:col-span-4">
                  <input
                    type="text"
                    value={testPersonalMessage}
                    onChange={(e) => setTestPersonalMessage(e.target.value)}
                    placeholder="Note de test (optionnel)"
                    className="w-full rounded-lg border border-sand bg-ivory-surface/50 px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus-visible:border-navy focus-visible:bg-white focus-visible:outline-none dark:border-midnight-border-strong dark:bg-midnight-elevated dark:text-white"
                  />
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="button"
                    onClick={() => void handleSendTest()}
                    disabled={!ccConnected || sendTestEmail.isPending || !testEmail.trim()}
                    title={
                      ccConnected
                        ? 'Envoyer un aperçu par email via Constant Contact'
                        : 'Connectez Constant Contact en haut de page'
                    }
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {sendTestEmail.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    Tester
                  </button>
                </div>
              </div>

              {testSentInfo && (
                <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                  ✓ Test envoyé à {testSentInfo.recipients.join(', ')} à {testSentInfo.at} (vérifiez
                  aussi Spam / Promotions si besoin).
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

            {/* Step B: Save / Update Official Draft in Constant Contact */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] text-slate-600 dark:text-slate-300">
                {!ccConnected ? (
                  'Connectez Constant Contact en haut de page pour enregistrer et tester.'
                ) : savedCcDraft ? (
                  <span className="inline-flex flex-wrap items-center gap-2 font-medium text-emerald-700 dark:text-emerald-300">
                    <span>
                      ✓ Brouillon enregistré
                      {lastSavedHtml && lastSavedHtml !== liveHtml
                        ? ' (modifications non sauvegardées)'
                        : ''}
                    </span>
                    <a
                      href={savedCcDraft.editUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-navy underline underline-offset-2 dark:text-champagne-light"
                    >
                      Ouvrir dans Constant Contact
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </span>
                ) : (
                  'Satisfait du test ? Enregistrez le brouillon officiel dans Constant Contact.'
                )}
              </div>

              <button
                type="button"
                onClick={() => void handleSaveToCc()}
                disabled={!ccConnected || createCcDraft.isPending}
                className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-navy-light disabled:cursor-not-allowed disabled:opacity-50 dark:bg-champagne dark:text-midnight-canvas dark:hover:bg-champagne-light"
              >
                {createCcDraft.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {savedCcDraft ? 'Mettre à jour le brouillon CC' : 'Enregistrer en brouillon CC'}
              </button>
            </div>

            {createCcDraft.isError && (
              <p className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-[11px] text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200">
                {createCcDraft.error instanceof Error
                  ? createCcDraft.error.message
                  : 'Erreur lors de la création du brouillon.'}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
