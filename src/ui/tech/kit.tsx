import { useEffect, useState, type ReactNode } from 'react';

/** 세부 기술 그림에 쓰는 공통 도구 */

/* ───────── 공통 도구 ───────── */

export const C = {
  ink: 'var(--ink)',
  mid: 'var(--ink-2)',
  dim: 'var(--ink-3)',
  lamp: 'var(--lamp)',
  line: 'rgba(160,182,226,0.34)',
  soft: 'rgba(150,175,225,0.12)',
  attn: '#f5a34a',
  ff: '#5aaeee',
  norm: '#ecd35a',
  emb: '#ee7fa6',
  proj: '#a58df0',
  out: '#7fd08f',
  bad: '#ff8a7a',
};
export const TOK = ['#7fd4ff', '#8ef0c9', '#ffd37a', '#ff9f8a', '#c9a6ff', '#f6a6d6'];

/** 정해진 수에서 항상 같은 값이 나오는 난수 (0..1) */
export const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const ease = (x: number) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function useClock(): number {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setT(1.3);
      return;
    }
    let raf = 0;
    let last = 0;
    const start = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < 42) return;
      last = now;
      setT(Math.max(0, (now - start) / 1000));
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  return t;
}

export function Txt(p: { x: number; y: number; children: ReactNode; size?: number; fill?: string; anchor?: 'start' | 'middle' | 'end'; bold?: boolean; mono?: boolean }) {
  return (
    <text
      x={p.x}
      y={p.y}
      fontSize={p.size ?? 10}
      fill={p.fill ?? C.mid}
      textAnchor={p.anchor ?? 'start'}
      fontWeight={p.bold ? 600 : 400}
      fontFamily={p.mono ? 'var(--font-mono)' : 'var(--font-body)'}
    >
      {p.children}
    </text>
  );
}

export function Rect(p: { x: number; y: number; w: number; h: number; fill?: string; stroke?: string; r?: number; op?: number; dash?: boolean }) {
  return (
    <rect
      x={p.x}
      y={p.y}
      width={Math.max(0, p.w)}
      height={Math.max(0, p.h)}
      rx={p.r ?? 3}
      fill={p.fill ?? 'none'}
      stroke={p.stroke ?? 'none'}
      strokeWidth={1.2}
      strokeDasharray={p.dash ? '3 3' : undefined}
      opacity={p.op ?? 1}
    />
  );
}

export function Line(p: { x1: number; y1: number; x2: number; y2: number; stroke?: string; op?: number; w?: number; dash?: boolean }) {
  return (
    <line x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} stroke={p.stroke ?? C.line} strokeWidth={p.w ?? 1.2} opacity={p.op ?? 1} strokeDasharray={p.dash ? '3 3' : undefined} />
  );
}

export function Svg({ children, label }: { children: ReactNode; label: string }) {
  return (
    <svg viewBox="0 0 320 170" role="img" aria-label={label} className="tv">
      {children}
    </svg>
  );
}

export function Gpu(p: { x: number; y: number; w: number; h: number; name: string; color?: string; lit?: number }) {
  return (
    <g>
      <Rect x={p.x} y={p.y} w={p.w} h={p.h} fill={C.soft} stroke={p.color ?? C.line} r={6} />
      {p.lit ? <Rect x={p.x} y={p.y} w={p.w} h={p.h} fill={p.color ?? C.lamp} r={6} op={0.22 * p.lit} /> : null}
      <Txt x={p.x + p.w / 2} y={p.y + p.h + 12} anchor="middle" size={9} fill={C.dim}>
        {p.name}
      </Txt>
    </g>
  );
}

