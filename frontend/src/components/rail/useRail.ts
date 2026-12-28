import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { useReducedMotion } from '../../lib/hooks';

interface Swing {
  el: HTMLElement;
  angle: number;
  speed: number;
  stiffness: number;
}

const MAX_ANGLE = 13;

export function useRail(ref: RefObject<HTMLElement | null>) {
  const still = useReducedMotion();
  const wake = useRef<(kick?: (s: Swing, i: number) => void) => void>(() => {});

  useEffect(() => {
    const rail = ref.current;
    if (!rail) return;

    let swings: Swing[] = [];
    const collect = () => {
      const known = new Map(swings.map((s) => [s.el, s]));
      swings = [...rail.querySelectorAll<HTMLElement>('[data-swing]')].map(
        (el) => known.get(el) ?? { el, angle: 0, speed: 0, stiffness: 11000 / Math.max(180, el.offsetHeight) },
      );
    };
    collect();
    const watcher = new MutationObserver(collect);
    watcher.observe(rail, { childList: true });

    let frame = 0;
    let last = 0;
    let lastX = rail.scrollLeft;
    let velocity = 0;
    let glide = 0;
    let dragging = false;

    const tick = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000 || 0.016);
      last = now;
      if (!dragging && Math.abs(glide) > 8) {
        rail.scrollLeft += glide * dt;
        glide *= Math.exp(-3.2 * dt);
      } else if (!dragging) glide = 0;

      const x = rail.scrollLeft;
      const raw = (x - lastX) / dt;
      lastX = x;
      const before = velocity;
      velocity += (raw - velocity) * 0.35;
      const push = (velocity - before) / dt;

      let moving = dragging || glide !== 0 || Math.abs(velocity) > 4;
      for (const s of swings) {
        const force = -s.stiffness * s.angle - 2.4 * s.speed - push * 0.055 - velocity * 0.035;
        s.speed += force * dt;
        s.angle = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, s.angle + s.speed * dt));
        if (Math.abs(s.angle) > 0.04 || Math.abs(s.speed) > 0.6) moving = true;
        s.el.style.rotate = `${s.angle.toFixed(3)}deg`;
      }
      if (moving) frame = requestAnimationFrame(tick);
      else {
        frame = 0;
        swings.forEach((s) => {
          s.angle = 0;
          s.speed = 0;
          s.el.style.rotate = '';
        });
      }
    };

    const start = (kick?: (s: Swing, i: number) => void) => {
      if (kick && !still) swings.forEach(kick);
      if (frame) return;
      last = performance.now();
      lastX = rail.scrollLeft;
      frame = requestAnimationFrame(tick);
    };
    wake.current = start;

    const onScroll = () => !still && start();

    let from = 0;
    let fromScroll = 0;
    let moved = false;
    let trail: { t: number; x: number }[] = [];
    const onMove = (e: PointerEvent) => {
      const dx = e.clientX - from;
      if (Math.abs(dx) > 5) moved = true;
      rail.scrollLeft = fromScroll - dx;
      trail.push({ t: e.timeStamp, x: e.clientX });
      if (trail.length > 6) trail.shift();
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      dragging = false;
      rail.dataset.dragging = '';
      const [a, b] = [trail[0], trail[trail.length - 1]];
      if (!still && a && b && b.t > a.t) glide = (-(b.x - a.x) / (b.t - a.t)) * 1000;
      start();
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || (e.target as Element).closest('button')) return;
      dragging = true;
      moved = false;
      glide = 0;
      from = e.clientX;
      fromScroll = rail.scrollLeft;
      trail = [];
      rail.dataset.dragging = '1';
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
      start();
    };
    const onClick = (e: MouseEvent) => {
      if (!moved) return;
      e.preventDefault();
      e.stopPropagation();
      moved = false;
    };
    const onOver = (e: PointerEvent) => {
      if (still || dragging || e.pointerType !== 'mouse') return;
      const el = (e.target as Element).closest<HTMLElement>('[data-swing]');
      if (!el || el.contains(e.relatedTarget as Node | null)) return;
      const s = swings.find((x) => x.el === el);
      if (s && Math.abs(s.speed) < 30) {
        s.speed += (e.movementX < 0 ? 1 : -1) * 24;
        start();
      }
    };

    rail.addEventListener('scroll', onScroll, { passive: true });
    rail.addEventListener('pointerdown', onDown);
    rail.addEventListener('click', onClick, true);
    rail.addEventListener('pointerover', onOver);
    return () => {
      cancelAnimationFrame(frame);
      watcher.disconnect();
      rail.removeEventListener('scroll', onScroll);
      rail.removeEventListener('pointerdown', onDown);
      rail.removeEventListener('click', onClick, true);
      rail.removeEventListener('pointerover', onOver);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [ref, still]);

  const settle = useCallback(() => wake.current((s, i) => (s.speed = (i % 2 ? -1 : 1) * (34 + ((i * 17) % 23)))), []);

  const page = useCallback(
    (by: 1 | -1) => {
      const rail = ref.current;
      if (!rail) return;
      const sign = getComputedStyle(rail).direction === 'rtl' ? -1 : 1;
      rail.scrollBy({ left: sign * by * rail.clientWidth * 0.7, behavior: still ? 'auto' : 'smooth' });
    },
    [ref, still],
  );

  return { settle, page };
}
