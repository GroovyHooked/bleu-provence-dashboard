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
        {LINKS.map((item) => {
          const Icon = item.icon;
          return (
            <a
              key={item.label}
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="group flex items-center justify-between rounded-xl border border-sand/80 bg-ivory/40 px-3 py-2.5 transition hover:border-champagne hover:bg-white dark:border-slate-800 dark:bg-slate-800/40 dark:hover:bg-slate-800"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-navy shadow-sm dark:bg-slate-900 dark:text-champagne-light">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-slate-800 dark:text-slate-100">
                    {item.label}
                  </p>
                  <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {item.desc}
                  </p>
                </div>
              </div>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400 opacity-0 transition group-hover:opacity-100" />
            </a>
          );
        })}
      </div>
    </Card>
  );
}
