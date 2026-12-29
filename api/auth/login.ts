import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  buildSessionCookieHeader,
  signSessionToken,
  verifyDashboardPassword,
} from '../_lib/auth.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Méthode non autorisée' });
  }

  try {
    if (!process.env.DASHBOARD_PASSWORD || !process.env.JWT_SECRET) {
      return res.status(500).json({
        error:
          'Configuration serveur incomplète : DASHBOARD_PASSWORD et JWT_SECRET doivent être définis.',
      });
    }

    const body =
      typeof req.body === 'string'
        ? (JSON.parse(req.body || '{}') as { password?: string })
        : ((req.body ?? {}) as { password?: string });

    const password = typeof body.password === 'string' ? body.password : '';
    if (!password) {
      return res.status(400).json({ error: 'Veuillez saisir votre mot de passe.' });
    }

    if (!verifyDashboardPassword(password)) {
      return res.status(401).json({ error: 'Mot de passe incorrect.' });
    }

    const token = await signSessionToken();
    res.setHeader('Set-Cookie', buildSessionCookieHeader(token));
    return res.status(200).json({ authenticated: true });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Erreur lors de la connexion.',
    });
  }
}
