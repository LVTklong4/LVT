'use client';

import { supabase } from '@/lib/supabase';

/**
 * Returns HTTP headers with the current Supabase Bearer access_token when logged in.
 */
export async function getAuthHeaders(extraHeaders = {}) {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.access_token) {
      return {
        ...extraHeaders,
        Authorization: `Bearer ${session.access_token}`
      };
    }
  } catch (e) {}
  return { ...extraHeaders };
}

/**
 * Wrapper around fetch() that automatically attaches the Supabase Bearer token.
 */
export async function authFetch(url, options = {}) {
  const headers = await getAuthHeaders(options.headers || {});
  return fetch(url, { ...options, headers });
}
