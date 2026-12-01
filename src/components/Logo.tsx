import {cn} from '../utils/cn';

interface LogoProps {
  size?: 'sm' | 'md';
  showText?: boolean;
  className?: string;
}

export function Logo({size = 'md', showText = true, className}: LogoProps) {
  const iconDim = size === 'sm' ? 'h-6 w-6' : 'h-7 w-7';
  return (
    <div className={cn('inline-flex items-center gap-2.5 whitespace-nowrap shrink-0', className)}>
      <svg
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className={cn(iconDim, 'shrink-0')}
      >
        <rect width="32" height="32" rx="8" className="fill-primary" />
        <circle cx="16" cy="16" r="7.5" stroke="white" strokeWidth="2.4" />
        <circle cx="16" cy="16" r="3" fill="white" />
      </svg>
      {showText && (
        <span className="font-display text-base font-bold tracking-tight text-foreground">
          FlowCapture
        </span>
      )}
    </div>
  );
}
