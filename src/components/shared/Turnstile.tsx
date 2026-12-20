import { useEffect, useRef } from 'react';

import { TURNSTILE_SITE_KEY, turnstileEnabled } from '@/lib/turnstile';

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

interface TurnstileApi {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loading: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT_SRC;
    s.async = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile did not load')));
    s.onerror = () => {
      loading = null;
      reject(new Error('Turnstile did not load'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

interface Props {
  /** Called with a fresh token, or '' when it expires or fails. */
  onToken: (token: string) => void;
  /** Change it to get a new token: each token works once. */
  resetKey?: number;
  action?: string;
}

/** Renders Cloudflare's check. Renders nothing when Turnstile is off. */
export function Turnstile({ onToken, resetKey = 0, action }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const tokenCb = useRef(onToken);
  useEffect(() => {
    tokenCb.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (!turnstileEnabled || !box.current) return;
    let cancelled = false;
    loadTurnstile()
      .then((ts) => {
        if (cancelled || !box.current) return;
        const dark = document.documentElement.classList.contains('dark');
        widget.current = ts.render(box.current, {
          sitekey: TURNSTILE_SITE_KEY,
          action,
          theme: dark ? 'dark' : 'light',
          size: 'flexible',
          callback: (t: string) => tokenCb.current(t),
          'expired-callback': () => tokenCb.current(''),
          'error-callback': () => tokenCb.current(''),
        });
      })
      .catch(() => tokenCb.current(''));
    return () => {
      cancelled = true;
      if (widget.current && window.turnstile) window.turnstile.remove(widget.current);
      widget.current = null;
    };
  }, [action]);

  useEffect(() => {
    if (resetKey === 0 || !widget.current || !window.turnstile) return;
    tokenCb.current('');
    window.turnstile.reset(widget.current);
  }, [resetKey]);

  if (!turnstileEnabled) return null;
  return <div ref={box} className="min-h-[65px] w-full" />;
}
