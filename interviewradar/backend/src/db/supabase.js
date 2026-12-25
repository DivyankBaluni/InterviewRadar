import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_KEY;

export const isLocalMode =
  !url ||
  !key ||
  url.includes('<project-ref>') ||
  key.startsWith('eyJ...');

// Service-role client — full access, backend only (null in local demo mode)
export const supabase = isLocalMode
  ? null
  : createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
