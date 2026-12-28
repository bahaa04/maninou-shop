import { useEffect, useRef, useState } from 'react';

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, options: Record<string, unknown>) => string;
      reset: (id: string) => void;
      remove: (id: string) => void;
    };
  }
}

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      loading = null;
      reject(new Error('turnstile-script'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

export function useTurnstile(sitekey: string | undefined, action: string) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const [token, setToken] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!sitekey || !el) return;
    let live = true;
    loadScript().then(
      () => {
        if (!live || !window.turnstile) return;
        widget.current = window.turnstile.render(el, {
          sitekey,
          action,
          appearance: 'interaction-only',
          theme: 'light',
          callback: (t: string) => {
            setToken(t);
            setFailed(false);
          },
          'expired-callback': () => setToken(''),
          'error-callback': () => {
            setToken('');
            setFailed(true);
          },
        });
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
      if (widget.current && window.turnstile) window.turnstile.remove(widget.current);
      widget.current = null;
    };
  }, [sitekey, action]);

  const reset = () => {
    setToken('');
    if (widget.current && window.turnstile) window.turnstile.reset(widget.current);
  };

  return { box, on: !!sitekey, token, failed, reset };
}
