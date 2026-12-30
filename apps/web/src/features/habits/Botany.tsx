export function Blossom({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y})`} aria-hidden="true">
      {[0, 72, 144, 216, 288].map((angle) => (
        <circle key={angle} transform={`rotate(${angle})`} cy="-2.0" r="1.65" fill={color} />
      ))}
      <circle r="1.15" fill="color-mix(in oklab, var(--bg-canvas) 75%, oklch(92% 0.06 88))" />
    </g>
  );
}

export function Fruit({
  x,
  y,
  color,
  bark,
  label,
  onTap,
  onHover,
}: {
  x: number;
  y: number;
  color: string;
  bark: string;
  label?: string;
  onTap?: () => void;
  onHover?: (active: boolean) => void;
}) {
  const interactive = Boolean(onTap || onHover);
  const glint = `color-mix(in oklab, ${color} 68%, oklch(97% 0.02 95))`;
  return (
    <g
      transform={`translate(${x} ${y})`}
      aria-hidden={interactive ? undefined : 'true'}
      role={onTap ? 'button' : undefined}
      tabIndex={onTap ? 0 : undefined}
      aria-label={label}
      className={interactive ? 'cursor-pointer focus-visible:outline-2' : undefined}
      onClick={onTap ? (e) => { e.stopPropagation(); onTap(); } : undefined}
      onKeyDown={onTap ? (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          onTap();
        }
      } : undefined}
      onPointerEnter={onHover ? () => onHover(true) : undefined}
      onPointerLeave={onHover ? () => onHover(false) : undefined}
      onFocus={onHover ? () => onHover(true) : undefined}
      onBlur={onHover ? () => onHover(false) : undefined}
    >
      {label && <title>{label}</title>}
      {interactive && <circle cx="1" cy="10.8" r="10" fill="transparent" />}
      <path d="M0 0 Q1.5 4.1 1 7.9" stroke={bark} strokeWidth="0.95" strokeLinecap="round" fill="none" opacity="0.82" />
      <circle cx="1" cy="10.9" r="3.6" fill={color} />
      <ellipse cx="-0.1" cy="9.6" rx="1.1" ry="0.7" transform="rotate(-24 -0.1 9.6)" fill={glint} opacity="0.65" />
    </g>
  );
}
