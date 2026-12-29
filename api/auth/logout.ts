import type { VercelRequest, VercelResponse } from '@vercel/node';
import { buildClearSessionCookieHeader } from '../_lib/auth.js';

export default function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Méthode non autorisée' });
  }

  res.setHeader('Set-Cookie', buildClearSessionCookieHeader());
  return res.status(200).json({ authenticated: false });
}
