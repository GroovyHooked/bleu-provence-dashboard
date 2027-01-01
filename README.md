# Bleu Provence · Command Center

Tableau de bord exécutif privé conçu pour le pilotage **Marketing, SEO, IA & Infrastructure** de [bleuprovencenaples.com](https://www.bleuprovencenaples.com).

- **Stack :** React 18, TypeScript, Vite, Tailwind CSS, TanStack Query, Recharts, Lucide React
- **Backend (BFF) :** Vercel Serverless Functions (`/api/*`) + Vercel Cron Jobs
- **Stockage optionnel :** Upstash Redis (avec fallback automatique en mémoire / scan à la demande)
- **Sécurité :** Authentification mono-utilisateur par cookie JWT `HttpOnly` (`bp_session`, 7 jours)

---

## 1. Les 4 vues du tableau de bord

- **Vue Matinale** — Synthèse exécutive, horloges doubles et alertes prioritaires (endpoints indisponibles, build Vercel Production en échec, régressions SSG/CSR, `robots.txt` / `sitemap.xml`, avis Google ≤ 3★ à traiter).
- **Marketing & SEO**
  - **Google Search Console** : KPIs, courbe comparative, pages en hausse, top pages & requêtes, répartition marque / hors marque, appareils, pays, sitemaps et explorateur enrichi.
  - **Shopify Fine Wines** : CA 30 j, commandes, analyse des stocks faibles avec pagination, filtres et détails produits.
  - **Avis Google Business Profile** : tri, filtres, pagination, brouillons de réponses IA (avec option d'inclure ou non l'invitation de contact, décochée par défaut) et publication directe.
  - **Veille presse** : flux Google News RSS, résumé exécutif IA & sentiment, favoris « À relayer » et génération de brouillons de posts.
  - **Liens rapides** vers les outils du quotidien.
- **Dev & Infra** — Uptime temps réel (Site, Shopify, Resy, Vins), scan SEO technique (HTML brut SSG/CSR, `robots.txt`, `sitemap.xml`), Core Web Vitals (PageSpeed Insights), commits/PRs GitHub et déploiements Vercel (Production / Preview).
- **Quotas IA** — Suivi en temps réel de l'utilisation Gemini / Gemma, calibration des limites par modèle, historique sur 7 jours, rafraîchissement du catalogue et réinitialisation du compteur du jour. Les avis et la veille presse disposent chacun de leur propre sélecteur de modèle IA (Free Tier Gemini / Gemma 4 et modèles Gemini 4 Paid Tier).

---

## 2. Développement local

```bash
npm install
cp .env.example .env.local
# Renseignez au minimum DASHBOARD_PASSWORD, JWT_SECRET et CRON_SECRET dans .env.local
```

Pour lancer le frontend **et** les fonctions `/api/*` en local :

```bash
npx vercel dev
```

*(Alternative frontend seul : `npm run dev`, qui proxifie `/api` vers `http://localhost:3000`.)*

---

## 3. Déploiement Vercel

1. Rendez-vous sur [vercel.com/new](https://vercel.com/new) et importez le dépôt `GroovyHooked/bleu-provence-dashboard`.
2. Laissez la détection automatique **Vite** : les rewrites SPA, le `maxDuration: 60` pour `api/reviews.ts` et `api/press-draft.ts`, ainsi que les Cron Jobs sont déjà configurés dans [`vercel.json`](vercel.json).
3. Configurez les variables d'environnement ci-dessous dans **Settings → Environment Variables**.
4. Déployez : deux Cron Jobs quotidiens sont automatiquement planifiés :
   - `/api/cron/seo-tech` — `0 7 * * *` (08:00 CET)
   - `/api/cron/press-watch` — `45 7 * * *` (08:45 CET)

---

## 4. Variables d'environnement

### Obligatoires au lancement (Authentification & Sécurité)

| Variable | Description |
| :--- | :--- |
| `DASHBOARD_PASSWORD` | Mot de passe unique d'accès au tableau de bord |
| `JWT_SECRET` | Secret de signature JWT (`openssl rand -hex 32`) |
| `CRON_SECRET` | Secret vérifié par `/api/cron/*` (`openssl rand -hex 24`) |

### Recommandées (GitHub & Vercel)

| Variable | Description |
| :--- | :--- |
| `GITHUB_TOKEN` | Fine-grained PAT GitHub (lecture seule sur Contents & Pull Requests) |
| `GITHUB_REPO` | Dépôt suivi au format `owner/repo` |
| `BP_VERCEL_TOKEN` | Token API Vercel (lecture seule sur Deployments) |
| `BP_VERCEL_PROJECT_ID` | ID du projet Vercel à suivre |
| `BP_VERCEL_TEAM_ID` | Optionnel — ID de l'équipe Vercel si le projet y appartient |

*(Le préfixe `BP_` est obligatoire car les variables `VERCEL_*` sont réservées par Vercel.)*

### Connecteurs progressifs (optionnels)

L'application fonctionne dès le premier déploiement sans ces variables (mode aperçu / fallback en mémoire selon le module) :

| Variable(s) | Effet si renseignée |
| :--- | :--- |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Persiste les scans SEO tech, la veille presse, les favoris « À relayer », l'usage IA et les caches |
| `GSC_OAUTH_CLIENT_ID` / `GSC_OAUTH_CLIENT_SECRET` / `GSC_OAUTH_REFRESH_TOKEN` *(ou `GSC_SERVICE_ACCOUNT_JSON`)* + `GSC_SITE_URL` | Connecte les vraies données Google Search Console (OAuth2 recommandé si les comptes de service sont bloqués) |
| `SHOPIFY_STORE_DOMAIN` + `SHOPIFY_CLIENT_ID` / `SHOPIFY_CLIENT_SECRET` *(ou ancien `SHOPIFY_ADMIN_TOKEN`)* | Connecte Shopify Admin API (domaine `xxx.myshopify.com`, Client Credentials Grant ou token legacy) |
| `PAGESPEED_API_KEY` | Évite les limites de quota public de l'API PageSpeed Insights |
| `GBP_OAUTH_REFRESH_TOKEN` *(+ `GBP_OAUTH_CLIENT_ID` / `GBP_OAUTH_CLIENT_SECRET`, sinon fallback sur `GSC_OAUTH_CLIENT_*` ; `GBP_ACCOUNT_ID` / `GBP_LOCATION_ID` auto-détectés si vides)* | Connecte l'API Google Business Profile (tous les avis, tri, filtres, pagination et publication directe des réponses) |
| `GBP_PLACE_ID` / `GOOGLE_PLACES_API_KEY` | Fallback Google Places API (New), limité aux 5 avis les plus pertinents |
| `GEMINI_API_KEY` *(optionnel : `GEMINI_MODEL`)* | Active la génération IA (réponses avis, brouillons presse, résumés & sentiment) via Google AI Studio ; recommandé |
| `PERPLEXITY_API_KEY` | Alternative Perplexity Sonar pour le résumé & sentiment IA de la veille presse |

Voir [`.env.example`](.env.example) pour la liste commentée complète.

---

## 5. Structure du projet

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
    ui/            # AiModelSelect, Badge, Card, Skeleton
    TopBar.tsx
  hooks/           # useAuth, useDashboardData, useDualClock, useTheme
  lib/             # aiModels.ts, api.ts, format.ts, types.ts
  pages/           # Login.tsx, Dashboard.tsx
```

---

## 6. Scripts & vérification

| Commande | Action |
| :--- | :--- |
| `npm run dev` | Lance le serveur Vite en local |
| `npm run typecheck` | Vérifie les types TypeScript (`tsc --noEmit`) |
| `npm run build` | Exécute `tsc --noEmit` (frontend + `/api/*`) puis `vite build` |
| `npm run preview` | Prévisualise le build de production Vite |
