// Public Supabase connection for the static build (2026-11-30, Cloudflare Pages).
// This is the project's PUBLIC anon key (role "anon"): it already ships to every
// browser in public/auth-callback.html and in the app. Row Level Security limits it
// to what the app may read, which includes names with catalog_status = public.
// Env vars SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY still win when set.
// Never put a service-role key here.
export const PUBLIC_SUPABASE_URL = 'https://uonadiozmdtrrgicsvyu.supabase.co';
export const PUBLIC_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVvbmFkaW96bWR0cnJnaWNzdnl1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY2MTY4MzUsImV4cCI6MjA5MjE5MjgzNX0.-3qCdK5mM-VRmpLD9ZA2Q8sk0seuYm2-WxiIboLyk-M';
