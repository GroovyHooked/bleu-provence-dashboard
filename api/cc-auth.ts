import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAuth } from './_lib/auth.js';
import {
  buildCcAuthorizeUrl,
  clearCcTokens,
  consumeCcOAuthState,
  createCcOAuthState,
  exchangeCcCodeForTokens,
  getConstantContactConfig,
} from './_lib/constant-contact.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // Déconnexion du compte Constant Contact
  if (req.method === 'DELETE') {
    if (!(await requireAuth(req, res))) return;
    await clearCcTokens();
    return res.status(200).json({ ok: true });
  }

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, DELETE');
    return res.status(405).json({ error: 'Méthode non autorisée' });
  }

  const action = typeof req.query.action === 'string' ? req.query.action : '';
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  const oauthError = typeof req.query.error === 'string' ? req.query.error : '';

  const config = getConstantContactConfig(req);

  // Étape 1 : redirection vers le consentement OAuth 2.0 Constant Contact
  if (action === 'login') {
    if (!(await requireAuth(req, res))) return;
    if (!config.clientId || !config.clientSecret || !config.redirectUri) {
      return res.status(400).json({
        error: 'Ajoutez CC_CLIENT_ID et CC_CLIENT_SECRET dans Vercel avant de connecter Constant Contact.',
      });
    }
    const newState = await createCcOAuthState();
    const authUrl = buildCcAuthorizeUrl(config.clientId, config.redirectUri, newState);
    res.setHeader('Location', authUrl);
    return res.status(302).end();
  }

  // Étape 2 : callback OAuth 2.0
  if (oauthError) {
    res.setHeader(
      'Location',
      `/?cc=error&reason=${encodeURIComponent(oauthError)}`
    );
    return res.status(302).end();
  }

  if (code) {
    if (!config.redirectUri) {
      res.setHeader('Location', '/?cc=error&reason=missing_redirect_uri');
      return res.status(302).end();
    }

    const validState = await consumeCcOAuthState(state);
    if (!validState) {
      res.setHeader('Location', '/?cc=error&reason=invalid_state');
      return res.status(302).end();
    }

    try {
      await exchangeCcCodeForTokens(code, config.redirectUri);
      res.setHeader('Location', '/?cc=connected');
      return res.status(302).end();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'oauth_exchange_failed';
      res.setHeader('Location', `/?cc=error&reason=${encodeURIComponent(msg)}`);
      return res.status(302).end();
    }
  }

  return res.status(400).json({ error: 'Action OAuth invalide.' });
}
