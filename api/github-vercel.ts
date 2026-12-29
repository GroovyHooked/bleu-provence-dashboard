import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth } from './_lib/auth.js';
import type {
  GitHubCommit,
  GitHubPullRequest,
  GithubVercelResponse,
  VercelDeployment,
} from './_lib/types.js';

interface RawCommit {
  sha: string;
  html_url: string;
  commit: {
    message: string;
    author?: { name?: string; date?: string };
  };
  author?: { login?: string } | null;
}

interface RawPr {
  number: number;
  title: string;
  html_url: string;
  created_at: string;
  head: { ref: string };
  user?: { login?: string } | null;
}

interface RawVercelDeployment {
  uid: string;
  target?: string | null;
  state?: string;
  readyState?: string;
  url: string;
  inspectorUrl?: string;
  created: number;
  buildingAt?: number;
  ready?: number;
  meta?: {
    githubCommitRef?: string;
    githubCommitMessage?: string;
    gitlabCommitRef?: string;
  };
}

function mapVercelDeployment(
  d: RawVercelDeployment,
  target: 'production' | 'preview'
): VercelDeployment {
  const createdMs = d.created;
  const startMs = d.buildingAt ?? d.created;
  const readyMs = d.ready ?? null;
  const durationSec =
    readyMs && readyMs > startMs ? Math.round((readyMs - startMs) / 1000) : null;

  return {
    id: d.uid,
    target,
    state: d.state ?? d.readyState ?? 'UNKNOWN',
    branch: d.meta?.githubCommitRef ?? d.meta?.gitlabCommitRef ?? '—',
    commitMessage: (d.meta?.githubCommitMessage ?? 'Déploiement sans message')
      .split('\n')[0]
      .slice(0, 90),
    createdAt: new Date(createdMs).toISOString(),
    readyAt: readyMs ? new Date(readyMs).toISOString() : null,
    durationSec,
    url: d.url.startsWith('http') ? d.url : `https://${d.url}`,
    inspectorUrl:
      d.inspectorUrl ?? `https://vercel.com/deployments/${d.uid}`,
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!(await requireAuth(req, res))) return;
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Méthode non autorisée' });
  }

  const githubToken = process.env.GITHUB_TOKEN;
  const githubRepo = process.env.GITHUB_REPO;
  const vercelToken = process.env.BP_VERCEL_TOKEN ?? process.env.VERCEL_TOKEN;
  const vercelProjectId = process.env.BP_VERCEL_PROJECT_ID ?? process.env.VERCEL_PROJECT_ID;
  const vercelTeamId = process.env.BP_VERCEL_TEAM_ID ?? process.env.VERCEL_TEAM_ID;

  const missingVars: string[] = [];
  if (!githubToken) missingVars.push('GITHUB_TOKEN');
  if (!githubRepo) missingVars.push('GITHUB_REPO');
  if (!vercelToken) missingVars.push('BP_VERCEL_TOKEN');
  if (!vercelProjectId) missingVars.push('BP_VERCEL_PROJECT_ID');

  const githubConfigured = Boolean(githubToken && githubRepo);
  const vercelConfigured = Boolean(vercelToken && vercelProjectId);
  const errors: string[] = [];

  let commits: GitHubCommit[] = [];
  let pullRequests: GitHubPullRequest[] = [];
  let productionDeployment: VercelDeployment | null = null;
  let previewDeployments: VercelDeployment[] = [];

  const tasks: Promise<void>[] = [];

  if (githubConfigured) {
    const ghHeaders = {
      Authorization: `Bearer ${githubToken}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    };

    tasks.push(
      (async () => {
        try {
          const [commitsRes, prsRes] = await Promise.all([
            fetch(`https://api.github.com/repos/${githubRepo}/commits?per_page=8`, {
              headers: ghHeaders,
            }),
            fetch(`https://api.github.com/repos/${githubRepo}/pulls?state=open&per_page=10`, {
              headers: ghHeaders,
            }),
          ]);

          if (commitsRes.ok) {
            const rawCommits = (await commitsRes.json()) as RawCommit[];
            commits = rawCommits.map((c) => ({
              sha: c.sha,
              shortSha: c.sha.slice(0, 7),
              message: c.commit.message.split('\n')[0].slice(0, 90),
              author: c.author?.login ?? c.commit.author?.name ?? 'Inconnu',
              date: c.commit.author?.date ?? new Date().toISOString(),
              url: c.html_url,
            }));
          } else {
            errors.push(`GitHub commits : HTTP ${commitsRes.status}`);
          }

          if (prsRes.ok) {
            const rawPrs = (await prsRes.json()) as RawPr[];
            pullRequests = rawPrs.map((pr) => ({
              number: pr.number,
              title: pr.title,
              branch: pr.head.ref,
              author: pr.user?.login ?? 'Inconnu',
              url: pr.html_url,
              createdAt: pr.created_at,
            }));
          } else {
            errors.push(`GitHub PRs : HTTP ${prsRes.status}`);
          }
        } catch (err) {
          errors.push(`GitHub : ${err instanceof Error ? err.message : 'Erreur réseau'}`);
        }
      })()
    );
  }

  if (vercelConfigured) {
    tasks.push(
      (async () => {
        try {
          const teamSuffix = vercelTeamId ? `&teamId=${encodeURIComponent(vercelTeamId)}` : '';
          const [prodRes, previewRes] = await Promise.all([
            fetch(
              `https://api.vercel.com/v6/deployments?projectId=${encodeURIComponent(
                vercelProjectId!
              )}&target=production&limit=1${teamSuffix}`,
              { headers: { Authorization: `Bearer ${vercelToken}` } }
            ),
            fetch(
              `https://api.vercel.com/v6/deployments?projectId=${encodeURIComponent(
                vercelProjectId!
              )}&target=preview&limit=4${teamSuffix}`,
              { headers: { Authorization: `Bearer ${vercelToken}` } }
            ),
          ]);

          if (prodRes.ok) {
            const prodJson = (await prodRes.json()) as {
              deployments?: RawVercelDeployment[];
            };
            const latest = prodJson.deployments?.[0];
            if (latest) {
              productionDeployment = mapVercelDeployment(latest, 'production');
            }
          } else {
            errors.push(`Vercel Prod : HTTP ${prodRes.status}`);
          }

          if (previewRes.ok) {
            const prevJson = (await previewRes.json()) as {
              deployments?: RawVercelDeployment[];
            };
            previewDeployments = (prevJson.deployments ?? []).map((d) =>
              mapVercelDeployment(d, 'preview')
            );
          } else {
            errors.push(`Vercel Preview : HTTP ${previewRes.status}`);
          }
        } catch (err) {
          errors.push(`Vercel : ${err instanceof Error ? err.message : 'Erreur réseau'}`);
        }
      })()
    );
  }

  await Promise.all(tasks);

  const payload: GithubVercelResponse = {
    configured: githubConfigured || vercelConfigured,
    githubConfigured,
    vercelConfigured,
    missingVars,
    checkedAt: new Date().toISOString(),
    repo: githubRepo ?? null,
    commits,
    pullRequests,
    productionDeployment,
    previewDeployments,
    errors,
  };

  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json(payload);
}
