import { supabase, isLocalMode } from '../db/supabase.js';
import { localStore } from '../db/localStore.js';

/**
 * Verifies Supabase JWT (or local demo token) and attaches user to req.user.
 * Returns 401 if token is missing or invalid.
 */
export async function authenticate(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid authorization header' });
  }

  const token = header.slice(7);

  if (isLocalMode) {
    const user = localStore.getUserByToken(token);
    if (!user) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
    req.user  = user;
    req.token = token;
    return next();
  }

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  req.user  = data.user;
  req.token = token;
  next();
}

/**
 * Admin-only gate. Must be used AFTER authenticate.
 * Checks if user has 'admin' role in user_metadata.
 */
export function requireAdmin(req, res, next) {
  if (req.user?.user_metadata?.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
}
