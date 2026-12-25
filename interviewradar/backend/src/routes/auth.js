import { Router } from 'express';
import { z }      from 'zod';
import { supabase, isLocalMode } from '../db/supabase.js';
import { localStore } from '../db/localStore.js';
import { logger }   from '../lib/logger.js';

const router = Router();

const loginSchema    = z.object({ email: z.string().email(), password: z.string().min(6) });
const registerSchema = loginSchema.extend({ display_name: z.string().min(1).optional() });

// POST /auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = loginSchema.parse(req.body);

    if (isLocalMode) {
      const result = localStore.login(email, password);
      if (result.error) return res.status(401).json({ error: result.error.message });
      return res.json({
        access_token: result.access_token,
        refresh_token: result.refresh_token,
        user: result.user,
        is_new: false,
      });
    }

    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return res.status(401).json({ error: error.message });

    const { data: profile } = await supabase
      .from('users')
      .select('*')
      .eq('id', data.user.id)
      .single();

    res.json({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      user: { ...data.user, ...profile },
      is_new: false,
    });
  } catch (err) {
    next(err.issues ? Object.assign(new Error('Validation error'), { status: 400 }) : err);
  }
});

// POST /auth/register
router.post('/register', async (req, res, next) => {
  try {
    const { email, password, display_name } = registerSchema.parse(req.body);
    const resolvedName = display_name ?? email.split('@')[0];

    if (isLocalMode) {
      const result = localStore.register(email, password, resolvedName);
      if (result.error) return res.status(400).json({ error: result.error.message });
      logger.info({ event: 'user_registered', userId: result.user.id, mode: 'local' });
      return res.status(201).json({
        access_token: result.access_token,
        refresh_token: result.refresh_token,
        user: result.user,
        is_new: true,
      });
    }

    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) return res.status(400).json({ error: error.message });

    if (data.user) {
      const { error: insertErr } = await supabase.from('users').insert({
        id:           data.user.id,
        email,
        display_name: resolvedName,
        created_at:   new Date().toISOString(),
      });
      if (insertErr) {
        logger.warn({ event: 'user_profile_insert_warn', err: insertErr.message });
      }
    }

    logger.info({ event: 'user_registered', userId: data.user?.id });

    res.status(201).json({
      access_token: data.session?.access_token ?? null,
      refresh_token: data.session?.refresh_token ?? null,
      requires_confirmation: !data.session,
      user: { ...data.user, display_name: resolvedName },
      is_new: true,
    });
  } catch (err) {
    next(err.issues ? Object.assign(new Error('Validation error'), { status: 400 }) : err);
  }
});

export default router;
