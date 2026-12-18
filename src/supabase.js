import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isConfigured = Boolean(url && key);
// .origin drops a pasted path such as /rest/v1/, which breaks every request.
export const stream = new URLSearchParams(window.location.search).has('stream') || window.lucidOverlay === true;
export const supabase = isConfigured ? createClient(new URL(url).origin, key, stream ? {
  auth: {persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'lucid-screen'}
} : {}) : null;
