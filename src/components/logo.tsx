import { BRAND } from '@/config';
import { cn } from '@/lib/utils';
/** One path splits into two outcomes: the chosen branch ends in a filled point, the other stays open. */
export const Mark = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 32 32" fill="none" aria-hidden className={cn('size-7', className)}>
    <rect width="32" height="32" rx="8" fill="#0B1220" className="dark:fill-[#1e2a47]" />
    <path d="M8 24V8M8 16h5c5 0 4-7 9-7M8 16h5c5 0 4 7 9 7" stroke="#A5B4FC" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="23.5" cy="9" r="3" fill="#2DD4BF" /><circle cx="23.5" cy="23" r="2.2" stroke="#A5B4FC" strokeWidth="2" />
  </svg>
);
export const Logo = ({ className, inverse }: { className?: string; inverse?: boolean }) => <span className={cn(inverse && 'text-white', 'inline-flex items-center gap-2 text-[17px] font-semibold tracking-tight', className)}><Mark />{BRAND.name}</span>;
