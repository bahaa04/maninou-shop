import { cn } from '../../lib/format';

export function HangerSymbol() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true">
      <defs>
        <linearGradient id="mn-steel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f3f5f5" />
          <stop offset="0.45" stopColor="#b4bbbf" />
          <stop offset="1" stopColor="#62696d" />
        </linearGradient>
        <linearGradient id="mn-clip" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#6d7478" />
          <stop offset="0.35" stopColor="#eef0f1" />
          <stop offset="1" stopColor="#7f878b" />
        </linearGradient>
      </defs>
      <symbol id="mn-hanger" viewBox="0 0 160 60">
        <path d="M80 42V34C80 25 93.5 25 93.5 13.5A13.5 13.5 0 0 0 66.5 13.5V17" fill="none" stroke="#4c5357" strokeWidth="4.6" strokeLinecap="round" />
        <path d="M79.4 42V34C79.4 24.6 92.8 24.6 92.8 13.5A12.9 12.9 0 0 0 67 13.5V17" fill="none" stroke="#dfe3e5" strokeWidth="1.7" strokeLinecap="round" />
        <rect x="12" y="40" width="136" height="6" rx="3" fill="url(#mn-steel)" stroke="#565d61" strokeWidth="0.6" />
        {[22, 122].map((x) => (
          <g key={x}>
            <path d={`M${x + 1} 36.5h14l1.6 18h-17.2z`} fill="url(#mn-clip)" stroke="#4c5357" strokeWidth="0.7" />
            <rect x={x - 0.8} y="53" width="17.6" height="5.4" rx="1.2" fill="#1b1716" />
            <circle cx={x + 8} cy="43" r="2.1" fill="#50575b" />
          </g>
        ))}
      </symbol>
    </svg>
  );
}

export function Hanger({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 160 60" className={cn('pointer-events-none relative z-10 mx-auto block', className)} aria-hidden="true">
      <use href="#mn-hanger" />
    </svg>
  );
}
