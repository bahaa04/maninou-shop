import { useEffect, useSyncExternalStore } from 'react';

function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export const useReducedMotion = () => useMediaQuery('(prefers-reduced-motion: reduce)');

export function useTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} | Maninou Shop` : 'Maninou Shop, boutique homme à Bordj Bou Arreridj';
  }, [title]);
}
