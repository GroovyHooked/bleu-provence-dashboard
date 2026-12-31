# Bleu Provence · Command Center

Tableau de bord exécutif privé conçu pour le pilotage **Marketing, SEO & Infrastructure** de [bleuprovencenaples.com](https://www.bleuprovencenaples.com).

- **Stack :** React, TypeScript, Vite, Tailwind CSS, TanStack Query, Recharts
- **Backend (BFF) :** Vercel Serverless Functions (`/api/*`) + Vercel Cron Jobs
- **Stockage optionnel :** Upstash Redis (avec fallback automatique en mémoire / scan à la demande)
- **Sécurité :** Authentification mono-utilisateur par cookie JWT `HttpOnly` (`bp_session`, 7 jours)

---

## 1. Développement local

```bash
npm install
cp .env.example .env.local
# Renseignez au minimum DASHBOARD_PASSWORD et JWT_SECRET dans .env.local
```

Pour lancer le frontend **et** les fonctions `/api/*` en local :

```bash
npx vercel dev
```

*(Alternative frontend seul : `npm run dev`, qui proxifie `/api` vers `http://localhost:3000`.)*

---

## 2. Création du dépôt GitHub & déploiement Vercel

```bash
git init
git add .
git commit -m "feat: initial Bleu Provence Command Center"
gh repo create bleu-provence-dashboard --private --source=. --push
```

1. Rendez-vous sur [vercel.com/new](https://vercel.com/new) et importez `bleu-provence-dashboard`.
2. Laissez la détection automatique **Vite** (la configuration des rewrites SPA et des Cron Jobs est déjà dans `vercel.json`).
3. Configurez les variables d'environnement ci-dessous dans **Settings → Environment Variables**.
4. Déployez : les deux Cron Jobs quotidiens seront automatiquement planifiés :
   - `/api/cron/seo-tech` — `0 7 * * *` (08:00 CET)
   - `/api/cron/press-watch` — `45 7 * * *` (08:45 CET)

---

## 3. Variables d'environnement

### Obligatoires au lancement

| Variable | Description |
| :--- | :--- |
| `DASHBOARD_PASSWORD` | Mot de passe unique d'accès au tableau de bord |
| `JWT_SECRET` | Secret de signature JWT (`openssl rand -hex 32`) |
| `CRON_SECRET` | Secret vérifié par `/api/cron/*` (`openssl rand -hex 24`) |
| `GITHUB_TOKEN` | Fine-grained PAT GitHub (lecture seule sur Contents & Pull Requests) |
| `BP_VERCEL_TOKEN` | Token API Vercel (lecture seule sur Deployments) |

*(Préfixe `BP_` obligatoire car les noms `VERCEL_*` sont réservés par Vercel. Pensez aussi à `GITHUB_REPO` au format `owner/repo` et `BP_VERCEL_PROJECT_ID` — ainsi que `BP_VERCEL_TEAM_ID` si le projet est dans une équipe — pour afficher les données GitHub et Vercel.)*

### Connecteurs progressifs (optionnels)

L'application fonctionne proprement dès le premier déploiement sans ces variables :

| Variable | Effet si renseignée |
| :--- | :--- |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Persiste les scans SEO tech, la veille presse et les favoris « À relayer » |
| `GSC_SERVICE_ACCOUNT_JSON` / `GSC_SITE_URL` | Remplace le mode aperçu GSC par les vraies données Search Console (28 j) |
| `SHOPIFY_STORE_DOMAIN` / `SHOPIFY_ADMIN_TOKEN` | Remplace le mode aperçu Shopify par le CA 30 j, commandes et stocks faibles |
| `PAGESPEED_API_KEY` | Évite les limites de quota public de l'API PageSpeed Insights |
| `GBP_OAUTH_REFRESH_TOKEN` | Connecte la vraie API Google Business Profile (tous les avis, tri récents/mauvais, filtres, pagination et publication directe des réponses IA) |
| `PERPLEXITY_API_KEY` | Ajoute un résumé exécutif IA et le sentiment (`positif` / `neutre` / `négatif`) à la veille presse |

---

## 4. Structure principale

```text
api/
  _lib/            # Auth JWT, Redis fallback, scanner SSG/PSI, parser RSS presse
  auth/            # login.ts, logout.ts, me.ts
  cron/            # seo-tech.ts, press-watch.ts
  health.ts        # Uptime temps réel (Site, Shopify, Resy, Vins)
  seo-tech.ts      # GET/POST scan HTML brut + robots + sitemap + Core Web Vitals
  github-vercel.ts # Commits, PRs et déploiements Production/Preview
  press.ts         # GET/POST/PATCH veille Google News RSS
  gsc.ts           # Google Search Console (avec fallback aperçu)
  shopify.ts       # Shopify Fine Wines (avec fallback aperçu)
src/
  components/      # TopBar, cartes marketing/*, cartes dev/*, ui/*
  hooks/           # useAuth, useTheme, useDualClock, useDashboardData
  pages/           # Login.tsx, Dashboard.tsx (3 vues)
```

---

## 5. Vérification

```bash
npm run build
```

La commande exécute `tsc --noEmit` (frontend + endpoints `/api/*`) puis `vite build`.
