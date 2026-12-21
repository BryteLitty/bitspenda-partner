// Cloudflare Turnstile: the "not a bot" check on sign-in forms. Off when
// VITE_TURNSTILE_SITE_KEY is not set, so local and test builds work without it.
export const TURNSTILE_SITE_KEY: string = import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '';
export const turnstileEnabled = TURNSTILE_SITE_KEY !== '';
