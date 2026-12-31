import {
  CalendarCheck,
  ExternalLink,
  Globe,
  Mail,
  Search,
  Share2,
  ShoppingBag,
  Triangle,
  Compass,
} from 'lucide-react';
import { Card } from '../ui/Card';

const LINKS = [
  {
    label: 'Constant Contact',
    desc: 'Newsletters & campagnes email',
    url: 'https://app.constantcontact.com/',
    icon: Mail,
  },
  {
    label: 'Meta Business Suite',
    desc: 'Instagram & Facebook',
    url: 'https://business.facebook.com/',
    icon: Share2,
  },
  {
    label: 'Google Business Profile',
    desc: 'Avis & fiche locale Naples',
    url: 'https://business.google.com/',
    icon: Globe,
  },
  {
    label: 'Resy OS',
    desc: 'Réservations & plan de salle',
    url: 'https://os.resy.com/',
    icon: CalendarCheck,
  },
  {
    label: 'Shopify Admin',
    desc: 'bleuprovencefinewines.com',
    url: 'https://bleuprovencefinewines.com/admin',
    icon: ShoppingBag,
  },
  {
    label: 'Google Search Console',
    desc: 'Performances SEO & indexation',
    url: 'https://search.google.com/search-console',
    icon: Search,
  },
  {
    label: 'Vercel Dashboard',
    desc: 'Déploiements & logs',
    url: 'https://vercel.com/dashboard',
    icon: Triangle,
  },
];

export function QuickLinksCard() {
  return (
    <Card
      title="Accès rapides"
      subtitle="Outils quotidiens Bleu Provence"
      icon={<Compass className="h-4 w-4" />}
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {LINKS.map((item, index) => {
          const Icon = item.icon;
          const isTrailingOdd = LINKS.length % 2 === 1 && index === LINKS.length - 1;
          return (
            <a
              key={item.label}
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className={`group flex items-center justify-between rounded-xl border border-sand bg-ivory-surface px-3 py-2.5 transition hover:border-champagne hover:bg-white hover:shadow-sm dark:border-midnight-border dark:bg-midnight-elevated dark:hover:border-champagne/60 dark:hover:bg-midnight-card ${
                isTrailingOdd ? 'sm:col-span-2' : ''
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-sand-subtle bg-white text-navy shadow-sm transition group-hover:border-champagne/50 dark:border-midnight-border-strong dark:bg-midnight-card dark:text-champagne-light">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-navy dark:text-white">
                    {item.label}
                  </p>
                  <p className="truncate text-[11px] text-slate-600 dark:text-slate-300">
                    {item.desc}
                  </p>
                </div>
              </div>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-500 opacity-50 transition group-hover:text-navy group-hover:opacity-100 dark:text-slate-400 dark:group-hover:text-champagne-light" />
            </a>
          );
        })}
      </div>
    </Card>
  );
}
