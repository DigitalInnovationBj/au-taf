'use client';
import { useCallback, useEffect, useRef } from 'react';

const ROW = 44;
const VISIBLE = 5;

export type WheelItem = { value: number; label: string };

/** Une roue défilante façon réveil iOS : on fait glisser, elle se cale sur une valeur. */
export function Wheel({ items, value, onChange, width, label, align = 'center' }: { items: WheelItem[]; value: number; onChange: (v: number) => void; width?: number | string; label: string; align?: 'center' | 'left' | 'right' }) {
  const ref = useRef<HTMLDivElement>(null);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const frame = useRef(0);
  const lastIndex = useRef(-1);
  const index = Math.max(0, items.findIndex((i) => i.value === value));

  const paint = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const center = el.scrollTop / ROW;
    const from = Math.max(0, Math.floor(center) - 4);
    const to = Math.min(items.length - 1, Math.ceil(center) + 4);
    for (let i = from; i <= to; i++) {
      const child = el.children[i + 1] as HTMLElement | undefined;
      if (!child) continue;
      const d = i - center;
      const a = Math.min(1, Math.abs(d) / 2.6);
      child.style.transform = `perspective(400px) rotateX(${-d * 18}deg) scale(${1 - a * 0.12})`;
      child.style.opacity = String(1 - a * 0.75);
      child.style.color = Math.abs(d) < 0.5 ? 'var(--ink)' : 'var(--muted)';
    }
    const near = Math.round(center);
    if (near !== lastIndex.current && lastIndex.current !== -1) navigator.vibrate?.(4);
    lastIndex.current = near;
  }, [items.length]);

  // Positionne la roue sur la valeur (au montage et quand la valeur change de l'extérieur).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const target = index * ROW;
    if (Math.abs(el.scrollTop - target) > 2) el.scrollTo({ top: target, behavior: lastIndex.current === -1 ? 'auto' : 'smooth' });
    requestAnimationFrame(paint);
  }, [index, paint]);

  const onScroll = () => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(paint);
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      const i = Math.max(0, Math.min(items.length - 1, Math.round(el.scrollTop / ROW)));
      if (items[i] && items[i].value !== value) onChange(items[i].value);
    }, 90);
  };

  const step = (dir: number) => {
    const i = Math.max(0, Math.min(items.length - 1, index + dir));
    onChange(items[i].value);
  };

  return (
    <div
      ref={ref}
      className="wheel"
      onScroll={onScroll}
      role="spinbutton"
      tabIndex={0}
      aria-label={label}
      aria-valuetext={items[index]?.label}
      onKeyDown={(e) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); step(1); }
        if (e.key === 'ArrowUp') { e.preventDefault(); step(-1); }
      }}
      style={{ width, height: ROW * VISIBLE, textAlign: align }}
    >
      <div style={{ height: ROW * 2 }} aria-hidden="true" />
      {items.map((it) => (
        <div key={it.value} className="wheel-item num" onClick={() => onChange(it.value)} style={{ height: ROW, lineHeight: `${ROW}px` }}>
          {it.label}
        </div>
      ))}
      <div style={{ height: ROW * 2 }} aria-hidden="true" />
    </div>
  );
}

export const WHEEL_ROW = ROW;
