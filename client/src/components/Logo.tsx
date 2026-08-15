import { useId } from 'react';

interface LogoProps {
  size?: number;
  className?: string;
}

export default function Logo({ size = 32, className }: LogoProps) {
  const id = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      role="img"
      aria-label="NØX logo"
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--logo-stop-1, #F46A3A)" />
          <stop offset="1" stopColor="var(--logo-stop-2, #B4360D)" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill={`url(#${id})`} />
      <text
        x="32"
        y="45"
        textAnchor="middle"
        fontFamily="Ubuntu, 'Segoe UI', Arial, sans-serif"
        fontSize="38"
        fontWeight="700"
        fill="#FFFFFF"
      >
        Ø
      </text>
    </svg>
  );
}
