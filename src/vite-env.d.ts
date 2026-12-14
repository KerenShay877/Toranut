/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Supabase project URL. Empty means the app runs in local-only mode. */
  readonly VITE_SUPABASE_URL?: string;
  /** Supabase anon (public) key. Protected by Row Level Security policies. */
  readonly VITE_SUPABASE_ANON_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
