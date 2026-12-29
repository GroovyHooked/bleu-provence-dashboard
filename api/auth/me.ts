import type { VercelRequest, VercelResponse } from '@vercel/node';
import { isAuthenticated } from '../_lib/auth.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Méthode non autorisée' });
  }

  try {
    const authenticated = await isAuthenticated(req);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ authenticated });
  } catch {
    return res.status(200).json({ authenticated: false });
  }
}
