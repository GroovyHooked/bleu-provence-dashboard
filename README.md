# Bleu Provence · Command Center

Tableau de bord exécutif privé conçu pour le pilotage **Marketing, SEO, IA & Infrastructure** de [bleuprovencenaples.com](https://www.bleuprovencenaples.com).

- **Stack :** React 18, TypeScript, Vite, Tailwind CSS, TanStack Query, Recharts, Lucide React
- **Backend (BFF) :** Vercel Serverless Functions (`/api/*`) + Vercel Cron Jobs
- **Stockage optionnel :** Upstash Redis (avec fallback automatique en mémoire / scan à la demande)
- **Sécurité :** Authentification mono-utilisateur par cookie JWT `HttpOnly` (`bp_session`, 7 jours)

---

## 1. Les 5 vues du tableau de bord

- **Vue Matinale** — Synthèse exécutive, horloges doubles et alertes prioritaires (endpoints indisponibles, build Vercel Production en échec, régressions SSG/CSR, `robots.txt` / `sitemap.xml`, avis Google ≤ 3★ à traiter).
- **Marketing & SEO**
  - **Google Search Console** : KPIs, courbe comparative, pages en hausse, top pages & requêtes, répartition marque / hors marque, appareils, pays, sitemaps et explorateur enrichi.
  - **Shopify Fine Wines (résumé)** : CA 30 j, commandes et aperçu des stocks faibles avec accès rapide à l'onglet dédié.
  - **Avis Google Business Profile** : tri, filtres, pagination, brouillons de réponses IA (avec option d'inclure ou non l'invitation de contact, décochée par défaut) et publication directe.
  - **Veille presse** : flux Google News RSS, résumé exécutif IA & sentiment, favoris « À relayer » et génération de brouillons de posts.
  - **Liens rapides** vers les outils du quotidien.
- **Shopify · Fine Wines** — Pilotage e-commerce & stocks cave : KPIs, répartition de l'inventaire (faibles 1–5, critiques 1–2, ruptures 0), priorités de réapprovisionnement (vendus 30 j), dernières commandes et suivi détaillé des stocks (vue tableau / cartes, filtres et pagination).
- **Dev & Infra** — Uptime temps réel (Site, Shopify, Resy, Vins), scan SEO technique (HTML brut SSG/CSR, `robots.txt`, `sitemap.xml`), Core Web Vitals (PageSpeed Insights), commits/PRs GitHub et déploiements Vercel (Production / Preview).
- **Quotas IA** — Suivi en temps réel de l'utilisation Gemini / Gemma, calibration des limites par modèle, historique sur 7 jours, rafraîchissement du catalogue et réinitialisation du compteur du jour. Les avis et la veille presse disposent chacun de leur propre sélecteur de modèle IA (Free Tier Gemini / Gemma 4 et modèles Gemini 4 Paid Tier).

---

## 2. Intégrations & automatisations

- **Connecteurs externes :** Google Search Console, Shopify Admin API, Google Business Profile (avec fallback Places API), PageSpeed Insights, GitHub, Vercel, Google News RSS et IA générative (Google Gemini / Gemma 4, alternative Perplexity Sonar).
- **Tâches planifiées (Vercel Cron Jobs, [`vercel.json`](vercel.json)) :**
  - `/api/cron/seo-tech` — `0 7 * * *` (08:00 CET)
  - `/api/cron/press-watch` — `45 7 * * *` (08:45 CET)
- **Fonctions IA longue durée :** `maxDuration: 60` configuré pour `api/reviews.ts` et `api/press-draft.ts`.
- **Persistance :** Upstash Redis (scans SEO tech, veille presse, favoris « À relayer », usage IA et caches), avec fallback automatique en mémoire.

---

## 3. Structure du projet

```text
api/
  _lib/            # ai-usage.ts, auth.ts, gemini.ts, press-fetcher.ts, redis.ts, seo-scanner.ts, types.ts
  auth/            # login.ts, logout.ts, me.ts
  cron/            # seo-tech.ts, press-watch.ts
  ai-quotas.ts     # Suivi, calibration et historique des quotas IA
  github-vercel.ts # Commits, PRs et déploiements Production/Preview
  gsc.ts           # Google Search Console (courbes, pages en hausse, insights, explorateur)
  health.ts        # Uptime temps réel (Site, Shopify, Resy, Vins)
  press.ts         # GET/POST/PATCH veille Google News RSS
  press-draft.ts   # Génération de brouillons de posts presse (IA)
  reviews.ts       # Avis Google Business Profile / Places + brouillons & publication de réponses
  seo-tech.ts      # GET/POST scan HTML brut + robots.txt + sitemap.xml + Core Web Vitals
  shopify.ts       # Shopify Fine Wines (CA, commandes, stocks faibles & détails)
src/
  components/
    ai/            # AiQuotasTab.tsx
    dev/           # GithubVercelCard, SeoTechCard, UptimeCard, WebVitalsCard
    marketing/     # GscCard, PressWatchCard, QuickLinksCard, ReviewsCard, ShopifyCard
    shopify/       # ShopifyTab.tsx
    ui/            # AiModelSelect, Badge, Card, Skeleton
    TopBar.tsx
  hooks/           # useAuth, useDashboardData, useDualClock, useTheme
  lib/             # aiModels.ts, api.ts, format.ts, types.ts
  pages/           # Login.tsx, Dashboard.tsx
```

---

## 4. Scripts

| Commande | Action |
| :--- | :--- |
| `npm run dev` | Lance le serveur Vite en local |
| `npm run typecheck` | Vérifie les types TypeScript (`tsc --noEmit`) |
| `npm run build` | Exécute `tsc --noEmit` (frontend + `/api/*`) puis `vite build` |
| `npm run preview` | Prévisualise le build de production Vite |
