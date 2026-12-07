import { useId } from 'react';

/** L'icône Check, variante Graphite. */
export default function Logo({ size = 64, shadow = true }: { size?: number; shadow?: boolean }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="Au taf" style={{ display: 'block', flex: 'none', filter: shadow ? `drop-shadow(0 ${size * 0.06}px ${size * 0.12}px rgba(0,0,0,.45))` : undefined }}>
      <defs>
        <linearGradient id={`b${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2b2b2b" /><stop offset="1" stopColor="#121212" /></linearGradient>
        <radialGradient id={`h${id}`} cx="0.28" cy="0.18" r="0.75"><stop offset="0" stopColor="#fff" stopOpacity="0.1" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
        <linearGradient id={`s${id}`} gradientUnits="userSpaceOnUse" x1="27" y1="50" x2="45" y2="69"><stop offset="0" stopColor="#fff" /><stop offset="1" stopColor="#b9b9b9" /></linearGradient>
        <linearGradient id={`l${id}`} gradientUnits="userSpaceOnUse" x1="44" y1="69" x2="75" y2="32"><stop offset="0" stopColor="#ededed" /><stop offset="1" stopColor="#d3ff01" /></linearGradient>
        <filter id={`f${id}`} x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2.4" stdDeviation="2.2" floodColor="rgba(0,0,0,.55)" /></filter>
      </defs>
      <rect width="100" height="100" rx="23" fill={`url(#b${id})`} />
      <rect width="100" height="100" rx="23" fill={`url(#h${id})`} />
      <rect x="0.5" y="0.5" width="99" height="99" rx="22.5" fill="none" stroke="rgba(255,255,255,.07)" />
      <g filter={`url(#f${id})`} fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="12.5">
        <path d="M29 52 L44 67" stroke={`url(#s${id})`} />
        <path d="M44 67 L73 34" stroke={`url(#l${id})`} />
      </g>
    </svg>
  );
}
