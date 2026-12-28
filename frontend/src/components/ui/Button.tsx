import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';
import { cn } from '../../lib/format';

const look = {
  brick: 'bg-brick text-white hover:bg-brick-deep',
  outline: 'border-2 border-ridge bg-white text-ridge hover:bg-ridge hover:text-white',
  white: 'bg-white text-ridge hover:bg-blush',
  ghost: 'border-2 border-white/70 text-white hover:bg-white hover:text-ridge',
  quiet: 'text-ridge hover:bg-chalk',
};
const size = { lg: 'min-h-14 px-7 text-[1.05rem]', md: 'min-h-12 px-5' };

type Look = keyof typeof look;
type Size = keyof typeof size;

export const buttonClass = (l: Look = 'brick', s: Size = 'md', className?: string) =>
  cn(
    'inline-flex items-center justify-center gap-2.5 rounded-[3px] py-2 text-center leading-tight font-semibold transition-colors',
    'active:translate-y-px disabled:pointer-events-none disabled:opacity-45',
    look[l],
    size[s],
    className,
  );

export function Button({ look: l, size: s, className, type = 'button', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: Look; size?: Size }) {
  return <button type={type} className={buttonClass(l, s, className)} {...rest} />;
}

export function ButtonLink({ look: l, size: s, className, children, ...rest }: Omit<LinkProps, 'className'> & { look?: Look; size?: Size; className?: string; children: ReactNode }) {
  return (
    <Link className={buttonClass(l, s, className)} {...rest}>
      {children}
    </Link>
  );
}
