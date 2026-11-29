import React, { useMemo, useState, type ReactNode } from 'react';
import { C, Gpu, Line, Rect, Svg, TOK, Txt, clamp01, ease, lerp, rnd, useClock } from './tech/kit';
import * as M from './tech/more';

/**
 * 세부 기술 탭: 모델 구조·양자화·병렬 처리·서빙에 쓰이는 용어를 그림으로 보여준다.
 * 그림 속 숫자와 움직임은 개념을 보여주기 위한 예시다.
 */

/* ───────── 모델 구조 기술 ───────── */

function MoE({ t }: { t: number }) {
  const step = Math.floor(t / 1.9);
  const ph = (t / 1.9) % 1;
  const a = Math.floor(rnd(step) * 8);
  const b = (a + 1 + Math.floor(rnd(step + 9) * 7)) % 8;
  const ey = (i: number) => 12 + i * 18.5;
  return (
    <Svg label="라우터가 전문가 8개 중 2개를 고르는 모습">
      <circle cx={24} cy={85} r={7} fill={TOK[step % TOK.length]} />
      <Txt x={24} y={106} anchor="middle" size={9}>토큰</Txt>
      <Line x1={32} y1={85} x2={58} y2={85} />
      <Rect x={58} y={68} w={56} h={34} fill={C.soft} stroke={C.line} r={6} />
      <Txt x={86} y={89} anchor="middle" fill={C.ink}>라우터</Txt>
      {Array.from({ length: 8 }, (_, i) => {
        const on = i === a || i === b;
        return (
          <g key={i}>
            <Line x1={114} y1={85} x2={178} y2={ey(i) + 7} stroke={on ? C.lamp : C.line} op={on ? 1 : 0.35} />
            <Rect x={178} y={ey(i)} w={58} h={14} fill={on ? C.ff : C.soft} stroke={on ? C.ff : C.line} op={on ? 0.5 + 0.5 * Math.sin(Math.PI * ph) : 1} />
            <Txt x={207} y={ey(i) + 10.5} anchor="middle" size={9} fill={on ? '#0b1020' : C.dim} bold={on}>
              전문가 {i + 1}
            </Txt>
            {on && <Line x1={236} y1={ey(i) + 7} x2={284} y2={85} stroke={C.lamp} />}
            {on && <circle cx={lerp(114, 178, ease(ph * 2))} cy={lerp(85, ey(i) + 7, ease(ph * 2))} r={3} fill={C.lamp} opacity={ph < 0.5 ? 1 : 0} />}
            {on && <circle cx={lerp(236, 284, ease(ph * 2 - 1))} cy={lerp(ey(i) + 7, 85, ease(ph * 2 - 1))} r={3} fill={C.lamp} opacity={ph >= 0.5 ? 1 : 0} />}
          </g>
        );
      })}
      <circle cx={292} cy={85} r={9} fill="none" stroke={C.lamp} strokeWidth={1.2} />
      <Txt x={292} y={89} anchor="middle" fill={C.lamp} bold>Σ</Txt>
      <Txt x={86} y={128} anchor="middle" size={9}>8개 중 2개만 계산</Txt>
    </Svg>
  );
}

function MLA({ t }: { t: number }) {
  const n = 1 + (Math.floor(t / 0.9) % 7);
  return (
    <Svg label="일반 어텐션 캐시와 MLA 캐시의 크기 비교">
      <Txt x={10} y={18} fill={C.ink} bold>일반 어텐션: 토큰마다 K, V 전체를 저장</Txt>
      {Array.from({ length: n }, (_, i) => (
        <g key={i}>
          <Rect x={10 + i * 43} y={26} w={19} h={34} fill={C.attn} op={0.85} />
          <Rect x={30 + i * 43} y={26} w={19} h={34} fill={C.ff} op={0.85} />
        </g>
      ))}
      <Txt x={10} y={74} size={9} fill={C.dim}>토큰 {n}개 → 저장량 {n * 100}</Txt>
      <Txt x={10} y={102} fill={C.ink} bold>MLA: 작은 잠재 벡터 하나로 압축해 저장</Txt>
      {Array.from({ length: n }, (_, i) => (
        <Rect key={i} x={10 + i * 43} y={110} w={5} h={34} fill={C.lamp} />
      ))}
      <Txt x={10} y={158} size={9} fill={C.dim}>토큰 {n}개 → 저장량 약 {Math.round(n * 10.4)} (쓸 때 다시 펼침)</Txt>
    </Svg>
  );
}

function DSA({ t }: { t: number }) {
  const step = Math.floor(t / 2.4);
  const ph = (t / 2.4) % 1;
  const scores = Array.from({ length: 18 }, (_, i) => rnd(step * 31 + i));
  const top = [...scores].sort((x, y) => y - x)[3];
  return (
    <Svg label="인덱서가 점수를 매겨 상위 토큰만 고르는 모습">
      <Txt x={10} y={16} size={9}>인덱서가 매긴 점수</Txt>
      {scores.map((s, i) => {
        const on = s >= top;
        const x = 12 + i * 15;
        return (
          <g key={i}>
            <Rect x={x} y={86 - s * 52 * ease(ph * 3)} w={10} h={s * 52 * ease(ph * 3)} fill={on ? C.lamp : C.line} r={2} />
            <Rect x={x} y={92} w={10} h={10} fill={on ? C.attn : C.soft} stroke={on ? C.attn : C.line} r={2} />
            {on && <Line x1={x + 5} y1={102} x2={296} y2={140} stroke={C.lamp} op={ease(ph * 3 - 1)} />}
          </g>
        );
      })}
      <Txt x={10} y={118} size={9} fill={C.dim}>앞선 토큰 18개</Txt>
      <circle cx={296} cy={142} r={7} fill={TOK[0]} />
      <Txt x={284} y={146} anchor="end" size={9} fill={C.ink}>지금 토큰은 상위 4개만 참고</Txt>
    </Svg>
  );
}

function MTP({ t, who = 'MTP' }: { t: number; who?: string }) {
  const cyc = Math.floor(t / 4.2);
  const ph = (t / 4.2) % 1;
  const okCount = 2 + (cyc % 2);
  const base = 3;
  const bx = (i: number) => 12 + i * 37;
  return (
    <Svg label="초안 토큰 3개를 한 번에 검증하는 모습">
      <Txt x={12} y={18} size={9}>이미 만든 토큰</Txt>
      {Array.from({ length: base }, (_, i) => (
        <Rect key={i} x={bx(i)} y={26} w={32} h={22} fill={C.soft} stroke={C.line} />
      ))}
      {Array.from({ length: 3 }, (_, k) => {
        const i = base + k;
        const shown = ph > 0.08 + k * 0.09;
        const verified = ph > 0.55;
        const ok = k < okCount;
        const color = !verified ? C.lamp : ok ? C.out : C.bad;
        return shown ? (
          <g key={k}>
            <Rect x={bx(i)} y={26} w={32} h={22} fill={verified && ok ? C.out : 'none'} stroke={color} dash={!verified} op={verified && ok ? 0.85 : 1} />
            <Txt x={bx(i) + 16} y={41} anchor="middle" fill={verified && ok ? '#0b1020' : color} bold>
              {!verified ? '?' : ok ? '✓' : '✗'}
            </Txt>
          </g>
        ) : null;
      })}
      <Txt x={bx(base)} y={64} size={9} fill={C.lamp}>{who}가 내놓은 초안 3개</Txt>
      <Rect x={12} y={84} w={296} h={30} fill={C.soft} stroke={ph > 0.4 && ph < 0.6 ? C.lamp : C.line} r={6} />
      {ph > 0.4 && ph < 0.6 && <Rect x={12} y={84} w={296} h={30} fill={C.lamp} op={0.18} r={6} />}
      <Txt x={160} y={103} anchor="middle" fill={C.ink}>본 모델: 초안 3개를 한 번에 검증</Txt>
      <Txt x={12} y={136} size={9}>
        {ph < 0.55 ? '검증 전' : `${okCount}개 맞음 → 한 번 계산으로 토큰 ${okCount}개 확정`}
      </Txt>
      <Txt x={12} y={152} size={9} fill={C.dim}>틀린 자리부터는 본 모델의 답으로 바꾸므로 결과는 그대로</Txt>
    </Svg>
  );
}

function KVCache({ t }: { t: number }) {
  const n = 2 + (Math.floor(t / 1.1) % 7);
  const ph = (t / 1.1) % 1;
  return (
    <Svg label="KV 캐시가 쌓이고 새 토큰만 계산하는 모습">
      <Txt x={10} y={16} size={9}>토큰</Txt>
      {Array.from({ length: n }, (_, i) => {
        const isNew = i === n - 1;
        const x = 12 + i * 37;
        return (
          <g key={i}>
            <Rect x={x} y={24} w={30} h={18} fill={isNew ? C.lamp : C.soft} stroke={isNew ? C.lamp : C.line} op={isNew ? 0.5 + 0.5 * Math.sin(Math.PI * ph) : 1} />
            <Rect x={x} y={84} w={14} h={30} fill={C.attn} op={isNew ? ease(ph * 2) : 0.7} />
            <Rect x={x + 16} y={84} w={14} h={30} fill={C.ff} op={isNew ? ease(ph * 2) : 0.7} />
            {!isNew && <Line x1={12 + (n - 1) * 37 + 15} y1={42} x2={x + 15} y2={84} stroke={C.lamp} op={0.5 * Math.sin(Math.PI * ph)} />}
          </g>
        );
      })}
      <Txt x={10} y={74} size={9}>캐시에 저장된 K(주황), V(파랑)</Txt>
      <Txt x={10} y={136} fill={C.ink}>새 토큰 하나만 계산하고, 앞 토큰은 저장해 둔 값을 읽습니다</Txt>
      <Txt x={10} y={152} size={9} fill={C.dim}>캐시가 없으면 매번 {n}개를 전부 다시 계산</Txt>
    </Svg>
  );
}

/* ───────── 숫자 표현과 양자화 ───────── */

function Quant() {
  const [bits, setBits] = useState(3);
  const levels = 2 ** bits;
  const { orig, quant, err } = useMemo(() => {
    const o: string[] = [];
    const q: string[] = [];
    let e = 0;
    const N = 96;
    for (let i = 0; i <= N; i++) {
      const x = 14 + (i / N) * 292;
      const v = 0.62 * Math.sin((i / N) * Math.PI * 2.2) + 0.3 * Math.sin((i / N) * Math.PI * 5.3 + 1);
      const qv = (Math.round(((v + 1) / 2) * (levels - 1)) / (levels - 1)) * 2 - 1;
      e += Math.abs(v - qv);
      o.push(`${x.toFixed(1)},${(72 - v * 52).toFixed(1)}`);
      q.push(`${x.toFixed(1)},${(72 - qv * 52).toFixed(1)}`);
    }
    return { orig: o.join(' '), quant: q.join(' '), err: e / (N + 1) };
  }, [levels]);
  return (
    <>
      <Svg label="원래 값과 양자화된 값의 차이">
        {levels <= 32 &&
          Array.from({ length: levels }, (_, i) => {
            const y = 72 - ((i / (levels - 1)) * 2 - 1) * 52;
            return <Line key={i} x1={14} y1={y} x2={306} y2={y} op={0.3} />;
          })}
        <polyline points={orig} fill="none" stroke={C.mid} strokeWidth={1.2} />
        <polyline points={quant} fill="none" stroke={C.lamp} strokeWidth={1.8} strokeLinejoin="round" />
        <Txt x={14} y={146} fill={C.mid}>가는 선: 원래 값</Txt>
        <Txt x={120} y={146} fill={C.lamp}>굵은 선: {bits}비트로 저장한 값</Txt>
        <Txt x={14} y={162} size={9} fill={C.dim} mono>
          나타낼 수 있는 값 {levels}개 · 평균 오차 {err.toFixed(3)}
        </Txt>
      </Svg>
      <label className="tv-ctl">
        <span>비트 수 {bits}</span>
        <input id="tech-quant-bits" type="range" min={1} max={8} value={bits} onChange={(e) => setBits(Number(e.target.value))} />
      </label>
    </>
  );
}

const FORMATS: { name: string; parts: [number, string][]; bytes: string }[] = [
  { name: 'FP32', parts: [[1, C.emb], [8, C.norm], [23, C.ff]], bytes: '4바이트' },
  { name: 'BF16', parts: [[1, C.emb], [8, C.norm], [7, C.ff]], bytes: '2바이트' },
  { name: 'FP8', parts: [[1, C.emb], [4, C.norm], [3, C.ff]], bytes: '1바이트' },
  { name: 'FP4', parts: [[1, C.emb], [2, C.norm], [1, C.ff]], bytes: '0.5바이트' },
  { name: 'INT4', parts: [[4, C.out]], bytes: '0.5바이트' },
];

function Formats({ t }: { t: number }) {
  const hi = Math.floor(t / 1.6) % FORMATS.length;
  return (
    <Svg label="숫자 형식별 비트 구성">
      {FORMATS.map((f, r) => {
        let x = 46;
        const y = 10 + r * 25;
        return (
          <g key={f.name} opacity={r === hi ? 1 : 0.55}>
            <Txt x={8} y={y + 12} fill={C.ink} bold mono>{f.name}</Txt>
            {f.parts.flatMap(([count, color], pi) =>
              Array.from({ length: count }, (_, i) => {
                const cx = x;
                x += 6.6;
                return <rect key={`${pi}-${i}`} x={cx} y={y} width={5.6} height={16} rx={1.5} fill={color} />;
              }),
            )}
            <Txt x={312} y={y + 12} anchor="end" size={9} mono>{f.bytes}</Txt>
          </g>
        );
      })}
      <rect x={46} y={142} width={8} height={8} rx={2} fill={C.emb} />
      <Txt x={58} y={150} size={9}>부호</Txt>
      <rect x={92} y={142} width={8} height={8} rx={2} fill={C.norm} />
      <Txt x={104} y={150} size={9}>지수(크기 범위)</Txt>
      <rect x={184} y={142} width={8} height={8} rx={2} fill={C.ff} />
      <Txt x={196} y={150} size={9}>가수(세밀함)</Txt>
      <rect x={258} y={142} width={8} height={8} rx={2} fill={C.out} />
      <Txt x={270} y={150} size={9}>정수</Txt>
      <Txt x={8} y={166} size={9} fill={C.dim}>숫자 하나에 쓰는 비트가 절반이면 모델 크기도 절반</Txt>
    </Svg>
  );
}

function DsMla({ t }: { t: number }) {
  const glow = 0.6 + 0.4 * Math.sin(t * 2);
  const W = 296;
  const a = (512 / 1152) * W;
  const b = (144 / 1152) * W;
  return (
    <Svg label="KV 캐시 한 토큰의 저장 크기 비교">
      <Txt x={12} y={18} fill={C.ink} bold>BF16으로 저장</Txt>
      <Rect x={12} y={26} w={W} h={24} fill={C.ff} op={0.75} />
      <Txt x={18} y={42} size={9} fill="#0b1020" bold mono>숫자 576개 × 2바이트 = 1,152바이트</Txt>
      <Txt x={12} y={82} fill={C.ink} bold mono>fp8_ds_mla</Txt>
      <Rect x={12} y={90} w={a} h={24} fill={C.lamp} op={glow} />
      <Rect x={12 + a + 2} y={90} w={b} h={24} fill={C.proj} op={0.85} />
      <Txt x={18} y={106} size={9} fill="#0b1020" bold mono>FP8 512개 = 512</Txt>
      <Txt x={12 + a + 2 + b / 2} y={106} anchor="middle" size={9} fill="#0b1020" bold mono>144</Txt>
      <Rect x={12 + a + b + 4} y={90} w={W - a - b - 4} h={24} stroke={C.line} dash />
      <Txt x={12 + a + b + 10} y={106} size={9} fill={C.dim}>절약한 공간</Txt>
      <Txt x={12} y={134} size={9}>토큰 하나에 656바이트. 내용 부분 512개는 1바이트씩,</Txt>
      <Txt x={12} y={148} size={9}>나머지 144바이트에는 스케일과 위치 관련 부분이 들어갑니다.</Txt>
      <Txt x={12} y={164} size={9} fill={C.dim}>같은 메모리에 더 긴 문맥과 더 많은 동시 요청을 담습니다</Txt>
    </Svg>
  );
}

/* ───────── 병렬 처리 ───────── */

const GX = (i: number) => 14 + i * 76;

function TP({ t }: { t: number }) {
  const ph = (t / 2.4) % 1;
  return (
    <Svg label="텐서 병렬: 요청 하나를 GPU 4개가 나눠 계산">
      <circle cx={160} cy={14} r={6} fill={TOK[0]} />
      <Txt x={172} y={18} size={9}>요청 하나</Txt>
      {[0, 1, 2, 3].map((i) => {
        const cx = GX(i) + 32;
        return (
          <g key={i}>
            <Line x1={160} y1={20} x2={cx} y2={46} stroke={TOK[0]} op={0.7} />
            <Gpu x={GX(i)} y={46} w={64} h={58} name={`GPU ${i + 1}`} lit={Math.sin(Math.PI * ph)} color={TOK[0]} />
            <Rect x={GX(i) + 10} y={56} w={44} h={38} fill={C.proj} op={0.8} />
            <Txt x={cx} y={79} anchor="middle" size={9} fill="#0b1020" bold>행렬의 ¼</Txt>
            <Line x1={cx} y1={118} x2={cx} y2={134} stroke={C.lamp} op={ease(ph * 2 - 0.6)} />
          </g>
        );
      })}
      <Line x1={GX(0) + 32} y1={134} x2={GX(3) + 32} y2={134} stroke={C.lamp} op={ease(ph * 2 - 0.6)} w={1.6} />
      <Txt x={160} y={152} anchor="middle" size={9}>층마다 결과를 서로 맞춰야 해서 GPU 사이 통신이 잦습니다</Txt>
    </Svg>
  );
}

function DP({ t }: { t: number }) {
  return (
    <Svg label="데이터 병렬: GPU마다 다른 요청을 처리">
      {[0, 1, 2, 3].map((i) => {
        const ph = (t / 2.2 + i * 0.27) % 1;
        const cx = GX(i) + 32;
        return (
          <g key={i}>
            <circle cx={cx} cy={lerp(10, 40, ease(ph * 3))} r={6} fill={TOK[i]} opacity={ph < 0.9 ? 1 : 0} />
            <Gpu x={GX(i)} y={46} w={64} h={62} name={`GPU ${i + 1}`} lit={Math.sin(Math.PI * clamp01(ph * 1.2))} color={TOK[i]} />
            <Rect x={GX(i) + 8} y={54} w={48} h={20} fill={C.attn} op={0.8} />
            <Txt x={cx} y={68} anchor="middle" size={9} fill="#0b1020" bold>어텐션</Txt>
            <Rect x={GX(i) + 8} y={80} w={48} h={20} fill="none" stroke={TOK[i]} />
            <Txt x={cx} y={94} anchor="middle" size={9} fill={TOK[i]}>KV 캐시</Txt>
          </g>
        );
      })}
      <Txt x={160} y={138} anchor="middle" size={9}>요청마다 GPU 하나가 맡고, KV 캐시도 그 GPU에만 둡니다</Txt>
      <Txt x={160} y={153} anchor="middle" size={9} fill={C.dim}>캐시를 여러 GPU에 복제하지 않아 메모리를 아낍니다</Txt>
    </Svg>
  );
}

function EP({ t }: { t: number }) {
  const step = Math.floor(t / 2.2);
  const ph = (t / 2.2) % 1;
  return (
    <Svg label="전문가 병렬: 전문가를 GPU에 나눠 두고 토큰을 보냄">
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <Gpu x={GX(i)} y={64} w={64} h={50} name={`GPU ${i + 1}`} />
          <Rect x={GX(i) + 6} y={72} w={24} h={34} fill={C.ff} op={0.8} />
          <Rect x={GX(i) + 34} y={72} w={24} h={34} fill={C.ff} op={0.8} />
          <Txt x={GX(i) + 18} y={93} anchor="middle" size={9} fill="#0b1020" bold mono>E{i * 2 + 1}</Txt>
          <Txt x={GX(i) + 46} y={93} anchor="middle" size={9} fill="#0b1020" bold mono>E{i * 2 + 2}</Txt>
        </g>
      ))}
      {[0, 1, 2, 3].map((i) => {
        const to = (i + 1 + Math.floor(rnd(step * 7 + i) * 3)) % 4;
        const x0 = GX(i) + 32;
        const x1 = GX(to) + 32;
        const go = ph < 0.5 ? ease(ph * 2) : 1 - ease(ph * 2 - 1);
        const x = lerp(x0, x1, go);
        const y = 58 - 40 * Math.sin(Math.PI * go) * (0.5 + 0.12 * i);
        return (
          <g key={i}>
            <path d={`M${x0},58 Q${(x0 + x1) / 2},${58 - 80 * (0.5 + 0.12 * i)} ${x1},58`} fill="none" stroke={TOK[i]} strokeWidth={1} opacity={0.35} />
            <circle cx={x} cy={y} r={4} fill={TOK[i]} />
          </g>
        );
      })}
      <Txt x={160} y={140} anchor="middle" size={9}>토큰이 고른 전문가가 있는 GPU로 갔다가 돌아옵니다</Txt>
      <Txt x={160} y={155} anchor="middle" size={9} fill={C.dim}>전문가 하나는 한 GPU에 통째로 있어 쪼갤 필요가 없습니다</Txt>
    </Svg>
  );
}

function Combo({ t }: { t: number }) {
  const hi = Math.floor(t / 1.8) % 4;
  const cells = [
    { name: 'TP', a: '어텐션 TP', b: 'MoE TP' },
    { name: 'TEP', a: '어텐션 TP', b: 'MoE EP' },
    { name: 'DTP', a: '어텐션 DP', b: 'MoE TP' },
    { name: 'DEP', a: '어텐션 DP', b: 'MoE EP' },
  ];
  return (
    <Svg label="어텐션과 MoE 병렬 방식의 조합표">
      <Txt x={132} y={16} anchor="middle" size={9}>MoE를 TP로</Txt>
      <Txt x={246} y={16} anchor="middle" size={9}>MoE를 EP로</Txt>
      <Txt x={8} y={58} size={9}>어텐션을</Txt>
      <Txt x={8} y={70} size={9}>TP로</Txt>
      <Txt x={8} y={118} size={9}>어텐션을</Txt>
      <Txt x={8} y={130} size={9}>DP로</Txt>
      {cells.map((c, i) => {
        const x = 78 + (i % 2) * 114;
        const y = 26 + Math.floor(i / 2) * 60;
        const on = i === hi;
        return (
          <g key={c.name}>
            <Rect x={x} y={y} w={108} h={54} fill={on ? C.lamp : C.soft} stroke={on ? C.lamp : C.line} r={6} op={on ? 0.95 : 1} />
            <Txt x={x + 54} y={y + 24} anchor="middle" size={15} fill={on ? '#1b1508' : C.ink} bold mono>{c.name}</Txt>
            <Txt x={x + 54} y={y + 42} anchor="middle" size={9} fill={on ? '#1b1508' : C.dim}>{c.a} + {c.b}</Txt>
          </g>
        );
      })}
      <Txt x={8} y={164} size={9} fill={C.dim}>T = 텐서, D = 데이터, E = 전문가 병렬</Txt>
    </Svg>
  );
}

function WideEP({ t }: { t: number }) {
  const hi = Math.floor(t / 0.35) % 16;
  return (
    <Svg label="전문가를 적은 GPU에 몰아 둔 경우와 넓게 편 경우">
      <Txt x={10} y={16} fill={C.ink} bold>GPU 4개: 하나에 전문가 8개씩</Txt>
      {[0, 1, 2, 3].map((g) => (
        <g key={g}>
          <Rect x={10 + g * 76} y={24} w={70} h={34} fill={C.soft} stroke={C.line} r={5} />
          {Array.from({ length: 8 }, (_, e) => (
            <rect key={e} x={15 + g * 76 + (e % 4) * 15.5} y={29 + Math.floor(e / 4) * 13} width={13} height={10} rx={2} fill={C.ff} opacity={0.8} />
          ))}
        </g>
      ))}
      <Txt x={10} y={90} fill={C.ink} bold>Wide EP — GPU 16개: 하나에 전문가 2개씩</Txt>
      {Array.from({ length: 16 }, (_, g) => (
        <g key={g}>
          <Rect x={10 + g * 18.8} y={98} w={16} h={32} fill={g === hi ? C.lamp : C.soft} stroke={g === hi ? C.lamp : C.line} r={3} op={g === hi ? 0.4 : 1} />
          <rect x={13 + g * 18.8} y={102} width={10} height={10} rx={2} fill={C.ff} opacity={0.85} />
          <rect x={13 + g * 18.8} y={116} width={10} height={10} rx={2} fill={C.ff} opacity={0.85} />
        </g>
      ))}
      <Txt x={10} y={150} size={9}>GPU 하나가 들고 옮길 전문가 데이터가 줄어듭니다</Txt>
      <Txt x={10} y={164} size={9} fill={C.dim}>대신 GPU 사이를 오가는 통신망이 빨라야 합니다</Txt>
    </Svg>
  );
}

/* ───────── 서빙 방식 ───────── */

function PrefillDecode({ t }: { t: number }) {
  const ph = (t / 5) % 1;
  const out = Math.floor(clamp01((ph - 0.3) / 0.65) * 7);
  return (
    <Svg label="프리필은 한꺼번에, 디코드는 하나씩">
      <Txt x={10} y={16} fill={C.ink} bold>프리필: 프롬프트 전체를 한 번에 읽기</Txt>
      {Array.from({ length: 9 }, (_, i) => (
        <Rect key={i} x={10 + i * 33} y={24} w={28} h={22} fill={ph > 0.08 ? C.attn : C.soft} stroke={C.attn} op={ph > 0.08 && ph < 0.28 ? 0.6 + 0.4 * Math.sin(ph * 60) : ph > 0.08 ? 0.75 : 1} />
      ))}
      <Txt x={10} y={62} size={9} fill={C.dim}>토큰 9개를 병렬로 처리 → KV 캐시가 채워짐</Txt>
      <Txt x={10} y={92} fill={C.ink} bold>디코드: 답을 한 토큰씩 쓰기</Txt>
      {Array.from({ length: 7 }, (_, i) => (
        <Rect key={i} x={10 + i * 33} y={100} w={28} h={22} fill={i < out ? C.out : 'none'} stroke={i < out ? C.out : C.line} dash={i >= out} op={i === out - 1 ? 1 : 0.8} />
      ))}
      <Txt x={10} y={138} size={9} fill={C.dim}>한 번에 하나씩, 앞에서 만든 토큰을 보고 다음을 만듦</Txt>
      <Txt x={10} y={156} size={9}>프리필은 계산량이 크고, 디코드는 메모리를 읽는 일이 많습니다</Txt>
    </Svg>
  );
}

function Disagg({ t }: { t: number }) {
  const ph = (t / 4.4) % 1;
  const kx = lerp(108, 196, ease((ph - 0.3) / 0.25));
  const out = Math.floor(clamp01((ph - 0.58) / 0.4) * 5);
  return (
    <Svg label="프리필 작업자와 디코드 작업자를 따로 두는 구성">
      <Rect x={10} y={24} w={98} h={96} stroke={C.attn} r={8} dash />
      <Txt x={59} y={18} anchor="middle" fill={C.attn} bold>프리필 작업자</Txt>
      {[0, 1].map((i) => (
        <Rect key={i} x={20 + i * 42} y={50} w={36} h={44} fill={C.attn} op={ph < 0.3 ? 0.5 + 0.4 * Math.sin(ph * 50 + i) : 0.3} r={5} />
      ))}
      <Rect x={196} y={24} w={114} h={96} stroke={C.out} r={8} dash />
      <Txt x={253} y={18} anchor="middle" fill={C.out} bold>디코드 작업자</Txt>
      {[0, 1, 2].map((i) => (
        <Rect key={i} x={204 + i * 35} y={50} w={30} h={44} fill={C.out} op={ph > 0.55 ? 0.5 + 0.4 * Math.sin(ph * 50 + i) : 0.3} r={5} />
      ))}
      <Line x1={108} y1={72} x2={196} y2={72} dash />
      {ph > 0.3 && ph < 0.56 && (
        <g>
          <Rect x={kx - 16} y={62} w={32} h={20} fill={C.lamp} r={4} />
          <Txt x={kx} y={76} anchor="middle" size={9} fill="#1b1508" bold>KV</Txt>
        </g>
      )}
      <Txt x={152} y={58} anchor="middle" size={9}>캐시 전달</Txt>
      {Array.from({ length: out }, (_, i) => (
        <Rect key={i} x={204 + i * 21} y={128} w={17} h={12} fill={C.out} op={0.9} r={2} />
      ))}
      <Txt x={10} y={138} size={9} fill={C.dim}>프롬프트를 읽은 뒤</Txt>
      <Txt x={10} y={160} size={9}>읽기와 쓰기를 각자 잘 맞는 설정으로 따로 돌립니다</Txt>
    </Svg>
  );
}

function ContBatch({ t }: { t: number }) {
  const rows = [0, 1, 2, 3];
  const speed = 26;
  return (
    <Svg label="끝난 요청 자리에 새 요청이 바로 들어오는 배치">
      <defs>
        <clipPath id="cb-clip">
          <rect x={52} y={20} width={258} height={110} />
        </clipPath>
      </defs>
      {rows.map((r) => (
        <Txt key={r} x={10} y={41 + r * 27} size={9}>자리 {r + 1}</Txt>
      ))}
      <g clipPath="url(#cb-clip)">
        {rows.map((r) => {
          const bars: ReactNode[] = [];
          let x = -((t * speed) % 2000) + 52 - r * 17;
          for (let k = 0; k < 90 && x < 320; k++) {
            const w = 34 + rnd(r * 53 + k) * 92;
            if (x + w > 52)
              bars.push(<rect key={k} x={x} y={28 + r * 27} width={w - 3} height={18} rx={4} fill={TOK[(r * 2 + k) % TOK.length]} opacity={0.85} />);
            x += w;
          }
          return <g key={r}>{bars}</g>;
        })}
      </g>
      <Line x1={52} y1={20} x2={52} y2={130} stroke={C.lamp} />
      <Txt x={56} y={144} size={9} fill={C.lamp}>지금</Txt>
      <Txt x={10} y={162} size={9}>색 하나가 요청 하나. 빈 자리를 기다리지 않고 곧바로 채웁니다</Txt>
    </Svg>
  );
}

function PrefixCache({ t }: { t: number }) {
  const ph = (t / 4.6) % 1;
  const a = clamp01(ph / 0.45);
  const b = clamp01((ph - 0.55) / 0.2);
  return (
    <Svg label="같은 앞부분을 다시 계산하지 않고 재사용">
      <Txt x={10} y={18} fill={C.ink} bold>요청 A</Txt>
      <Rect x={10} y={26} w={190} h={22} stroke={C.line} />
      <Rect x={204} y={26} w={100} h={22} stroke={C.line} />
      <Rect x={10} y={26} w={Math.min(190, a * 294)} h={22} fill={C.attn} op={0.8} />
      <Rect x={204} y={26} w={Math.max(0, a * 294 - 194)} h={22} fill={TOK[0]} op={0.8} />
      <Txt x={16} y={41} size={9} fill={C.ink}>공통 지시문 (처음이라 전부 계산)</Txt>
      <Txt x={210} y={41} size={9} fill={C.ink}>질문 A</Txt>
      <Txt x={10} y={86} fill={C.ink} bold>요청 B</Txt>
      <Rect x={10} y={94} w={190} h={22} fill={ph > 0.5 ? C.lamp : 'none'} stroke={ph > 0.5 ? C.lamp : C.line} op={ph > 0.5 ? 0.45 : 1} />
      <Rect x={204} y={94} w={100} h={22} stroke={C.line} />
      <Rect x={204} y={94} w={b * 100} h={22} fill={TOK[1]} op={0.8} />
      <Txt x={16} y={109} size={9} fill={C.ink}>{ph > 0.5 ? '공통 지시문 (저장된 캐시 재사용)' : '공통 지시문'}</Txt>
      <Txt x={210} y={109} size={9} fill={C.ink}>질문 B</Txt>
      <Txt x={10} y={140} size={9}>앞부분이 같으면 그 KV 캐시를 그대로 가져다 씁니다</Txt>
      <Txt x={10} y={156} size={9} fill={C.dim}>긴 지시문이나 대화 기록이 반복될 때 첫 토큰이 빨리 나옵니다</Txt>
    </Svg>
  );
}

/* ───────── 성능 지표 ───────── */

function Latency({ t }: { t: number }) {
  const ph = (t / 5) % 1;
  const cur = lerp(20, 306, ph);
  const first = 118;
  const gap = 27;
  return (
    <Svg label="요청부터 첫 토큰까지, 토큰 사이 간격">
      <Line x1={14} y1={70} x2={310} y2={70} />
      <Line x1={20} y1={58} x2={20} y2={82} stroke={C.ink} />
      <Txt x={20} y={50} anchor="middle" size={9}>요청</Txt>
      {Array.from({ length: 8 }, (_, i) => {
        const x = first + i * gap;
        return x <= cur ? <Rect key={i} x={x - 8} y={61} w={16} h={18} fill={i === 0 ? C.lamp : C.out} r={3} /> : null;
      })}
      <Line x1={cur} y1={40} x2={cur} y2={98} stroke={C.lamp} dash />
      <Line x1={20} y1={108} x2={first} y2={108} stroke={C.lamp} w={1.6} />
      <Line x1={20} y1={103} x2={20} y2={113} stroke={C.lamp} />
      <Line x1={first} y1={103} x2={first} y2={113} stroke={C.lamp} />
      <Txt x={(20 + first) / 2} y={124} anchor="middle" fill={C.lamp} bold mono>TTFT</Txt>
      <Txt x={(20 + first) / 2} y={138} anchor="middle" size={9}>대기 + 프롬프트 읽기</Txt>
      <Line x1={first + gap * 3} y1={108} x2={first + gap * 4} y2={108} stroke={C.out} w={1.6} />
      <Line x1={first + gap * 3} y1={103} x2={first + gap * 3} y2={113} stroke={C.out} />
      <Line x1={first + gap * 4} y1={103} x2={first + gap * 4} y2={113} stroke={C.out} />
      <Txt x={first + gap * 3.5} y={124} anchor="middle" fill={C.out} bold mono>TPOT</Txt>
      <Txt x={first + gap * 3.5} y={138} anchor="middle" size={9}>토큰 사이 간격</Txt>
      <Txt x={14} y={160} size={9} fill={C.dim}>인터랙티비티(tok/s/user) ≈ 1 ÷ TPOT</Txt>
    </Svg>
  );
}

function Tradeoff({ t }: { t: number }) {
  const u = 0.5 + 0.5 * Math.sin(t * 0.7);
  const X = (v: number) => 34 + v * 270;
  const thr = (v: number) => 1 - Math.exp(-3.2 * v);
  const per = (v: number) => 1 / (1 + 4.5 * v);
  const pts = (f: (v: number) => number) =>
    Array.from({ length: 41 }, (_, i) => `${X(i / 40).toFixed(1)},${(118 - f(i / 40) * 96).toFixed(1)}`).join(' ');
  return (
    <Svg label="동시 사용자가 늘 때 전체 처리량과 사용자당 속도">
      <Line x1={34} y1={118} x2={308} y2={118} />
      <Line x1={34} y1={14} x2={34} y2={118} />
      <polyline points={pts(thr)} fill="none" stroke={C.ff} strokeWidth={1.8} />
      <polyline points={pts(per)} fill="none" stroke={C.out} strokeWidth={1.8} />
      <Line x1={X(u)} y1={14} x2={X(u)} y2={118} stroke={C.lamp} dash />
      <circle cx={X(u)} cy={118 - thr(u) * 96} r={4} fill={C.ff} />
      <circle cx={X(u)} cy={118 - per(u) * 96} r={4} fill={C.out} />
      <Txt x={300} y={30} anchor="end" size={9} fill={C.ff}>전체 처리량 (tok/s/GPU)</Txt>
      <Txt x={300} y={104} anchor="end" size={9} fill={C.out}>한 사람이 느끼는 속도</Txt>
      <Txt x={170} y={134} anchor="middle" size={9}>동시에 받는 요청 수 →</Txt>
      <Txt x={34} y={156} size={9} fill={C.dim}>많이 받을수록 GPU는 알뜰하게 쓰지만 각자는 느려집니다</Txt>
    </Svg>
  );
}

/* ───────── 생성 설정 ───────── */

const CANDS: [string, number][] = [
  ['Paris', 3.0],
  ['the', 2.1],
  ['a', 1.4],
  ['located', 0.9],
  ['Lyon', 0.3],
];

function Temperature() {
  const [temp, setTemp] = useState(1);
  const ex = CANDS.map(([, z]) => Math.exp(z / temp));
  const sum = ex.reduce((a, b) => a + b, 0);
  return (
    <>
      <Svg label="온도에 따라 달라지는 후보 확률">
        {CANDS.map(([label], i) => {
          const p = ex[i] / sum;
          return (
            <g key={label}>
              <Txt x={70} y={28 + i * 26} anchor="end" mono fill={C.ink}>{label}</Txt>
              <Rect x={78} y={17 + i * 26} w={190} h={14} fill={C.soft} />
              <Rect x={78} y={17 + i * 26} w={190 * p} h={14} fill={i === 0 ? C.lamp : C.mid} />
              <Txt x={308} y={28 + i * 26} anchor="end" size={9} mono>{Math.round(p * 100)}%</Txt>
            </g>
          );
        })}
        <Txt x={10} y={160} size={9} fill={C.dim}>
          {temp < 0.6 ? '낮으면 1등에 몰려 늘 비슷한 답' : temp > 1.4 ? '높으면 고르게 퍼져 답이 다양해짐' : '1.0은 모델이 낸 확률 그대로'}
        </Txt>
      </Svg>
      <label className="tv-ctl">
        <span>온도 {temp.toFixed(1)}</span>
        <input id="tech-temp" type="range" min={0.2} max={2} step={0.1} value={temp} onChange={(e) => setTemp(Number(e.target.value))} />
      </label>
    </>
  );
}

const SORTED: [string, number][] = [
  ['Paris', 0.46],
  ['the', 0.2],
  ['a', 0.12],
  ['located', 0.09],
  ['in', 0.06],
  ['Lyon', 0.04],
  ['known', 0.03],
];

function TopP() {
  const [p, setP] = useState(0.8);
  let cum = 0;
  return (
    <>
      <Svg label="누적 확률이 기준에 닿을 때까지의 후보만 남김">
        {SORTED.map(([label, prob], i) => {
          const keep = cum < p;
          cum += prob;
          return (
            <g key={label} opacity={keep ? 1 : 0.3}>
              <Txt x={70} y={22 + i * 19} anchor="end" mono fill={C.ink}>{label}</Txt>
              <Rect x={78} y={12 + i * 19} w={prob * 380} h={12} fill={keep ? C.lamp : C.mid} />
              <Txt x={84 + prob * 380} y={22 + i * 19} size={9} mono>{Math.round(prob * 100)}%</Txt>
              {keep ? null : <Txt x={308} y={22 + i * 19} anchor="end" size={9} fill={C.bad}>제외</Txt>}
            </g>
          );
        })}
        <Txt x={10} y={160} size={9} fill={C.dim}>위에서부터 더해 {Math.round(p * 100)}%가 될 때까지만 후보로 둡니다</Txt>
      </Svg>
      <label className="tv-ctl">
        <span>top-p {p.toFixed(2)}</span>
        <input id="tech-topp" type="range" min={0.1} max={1} step={0.05} value={p} onChange={(e) => setP(Number(e.target.value))} />
      </label>
    </>
  );
}

/* ───────── 목록 ───────── */

interface Tech {
  id: string;
  term: string;
  name: string;
  desc: string;
  keys: string;
  render: (t: number) => ReactNode;
}

interface Group {
  title: string;
  note: string;
  items: Tech[];
}

const GROUPS: Group[] = [
  {
    title: '모델 안의 기술',
    note: '모델 구조 자체에 들어 있는 장치들입니다.',
    items: [
      { id: 'bpe', term: 'BPE 토크나이저', name: 'Byte-Pair Encoding', keys: 'tokenizer 토크나이저 bpe wordpiece 토큰', desc: '글을 모델이 아는 조각(토큰)으로 나누는 방법입니다. 자주 붙어 나오는 글자 쌍을 하나로 합쳐 가며 조각 사전을 만듭니다.', render: (t) => <M.BPE t={t} /> },
      { id: 'attention', term: '셀프 어텐션', name: 'Self-attention · 인과 마스크', keys: 'self attention causal mask 어텐션 마스크 qkv', desc: '토큰마다 다른 토큰을 얼마나 참고할지 비율을 정해 정보를 가져옵니다. 글을 이어 쓰는 모델은 뒤쪽 토큰을 가려서 보지 못하게 합니다.', render: (t) => <M.Attention t={t} /> },
      { id: 'gqa', term: 'GQA · MQA', name: '키·값 헤드 공유', keys: 'grouped query attention multi-query mha 헤드', desc: '어텐션 헤드 여러 개가 K·V를 나눠 씁니다. 저장할 K·V가 줄어 KV 캐시가 작아지고, 품질은 거의 유지됩니다.', render: (t) => <M.GQA t={t} /> },
      { id: 'rope', term: 'RoPE', name: '회전 위치 임베딩', keys: 'rotary position embedding 위치 nope', desc: '토큰의 순서를 벡터의 회전 각도로 나타냅니다. 숫자 쌍마다 도는 속도가 달라 가까운 거리와 먼 거리를 함께 구분합니다.', render: (t) => <M.RoPE t={t} /> },
      { id: 'norm', term: 'RMSNorm · LayerNorm', name: '정규화', keys: 'rmsnorm layernorm normalization 정규화', desc: '층에 들어가기 전에 값의 전체 크기를 일정하게 맞춥니다. 층을 깊게 쌓아도 값이 폭주하거나 사라지지 않게 합니다.', render: (t) => <M.Norm t={t} /> },
      { id: 'act', term: 'ReLU · GELU · SwiGLU', name: '활성 함수', keys: 'activation relu gelu silu swish swiglu 활성', desc: '값을 한 번 꺾어 주는 함수입니다. 피드포워드 망의 두 행렬 사이에 들어가며, 최근 모델은 GELU나 SwiGLU를 주로 씁니다.', render: (t) => <M.Activation t={t} /> },
      { id: 'residual', term: '잔차 연결', name: 'Residual connection', keys: 'residual skip connection 잔차', desc: '층의 계산 결과에 들어온 값을 그대로 더합니다. 층마다 값을 조금씩 고쳐 나가는 구조가 됩니다.', render: (t) => <M.Residual t={t} /> },
      { id: 'moe', term: 'MoE', name: '전문가 혼합', keys: 'mixture of experts 라우터 shared expert 공유 전문가', desc: '피드포워드 망을 여러 개(전문가) 두고, 토큰마다 그중 몇 개만 골라 계산합니다. 전체 파라미터는 크지만 한 번에 쓰는 양은 적습니다.', render: (t) => <MoE t={t} /> },
      { id: 'mla', term: 'MLA', name: '다중 헤드 잠재 어텐션', keys: 'multi-head latent attention deepseek', desc: '어텐션이 기억해 둘 K, V를 작은 잠재 벡터 하나로 압축해 저장합니다. KV 캐시가 크게 줄어 같은 메모리로 더 긴 문맥을 다룹니다.', render: (t) => <MLA t={t} /> },
      { id: 'dsa', term: 'DSA', name: '희소 어텐션', keys: 'deepseek sparse attention indexer 인덱서', desc: '가벼운 인덱서가 앞선 토큰마다 점수를 매기고, 점수가 높은 일부만 어텐션에 씁니다. 문맥이 길어져도 계산이 그만큼 늘지 않습니다.', render: (t) => <DSA t={t} /> },
      { id: 'loop', term: '순환 트랜스포머', name: 'Loop transformer', keys: 'loop looped transformer 순환 glm-5.4 weight sharing', desc: '일부 층 묶음을 같은 가중치로 여러 번 지나갑니다. 파라미터를 늘리지 않고 계산 깊이를 늘리는 방법입니다.', render: (t) => <M.LoopT t={t} /> },
      { id: 'softmax', term: 'Logit · Softmax', name: '점수와 확률', keys: 'logit softmax 로짓 소프트맥스 확률', desc: '모델의 마지막 출력은 어휘마다 하나씩 나오는 점수(logit)입니다. Softmax가 이 점수들을 합이 1인 확률로 바꿉니다.', render: (t) => <M.Softmax t={t} /> },
      { id: 'autoreg', term: '자기회귀 생성', name: 'Autoregressive', keys: 'autoregressive 자기회귀 생성', desc: '토큰을 하나 만들고, 그것을 입력 끝에 붙여 다음 토큰을 만드는 일을 반복합니다. 글을 쓰는 모델이 답을 만드는 기본 방식입니다.', render: (t) => <M.AutoReg t={t} /> },
      { id: 'kv', term: 'KV 캐시', name: '키·값 캐시', keys: 'kv cache key value', desc: '이미 지나간 토큰의 K, V를 저장해 두고, 새 토큰을 만들 때 다시 계산하지 않고 읽기만 합니다. 서빙에서 GPU 메모리의 큰 몫을 차지합니다.', render: (t) => <KVCache t={t} /> },
      { id: 'mtp', term: 'MTP', name: '다중 토큰 예측', keys: 'multi-token prediction speculative decoding eagle', desc: '작은 보조 모듈이 다음 토큰 여러 개를 초안으로 내고, 본 모델이 한 번의 계산으로 한꺼번에 검증합니다. 맞은 만큼 건너뛰어 빨라지고, 결과는 평소와 같습니다.', render: (t) => <MTP t={t} /> },
      { id: 'context', term: '컨텍스트 창', name: 'Context window', keys: 'context window length 문맥 길이', desc: '모델이 한 번에 볼 수 있는 토큰 수의 한계입니다. 이 범위를 넘어간 앞부분은 답을 만들 때 쓰이지 않습니다.', render: (t) => <M.Context t={t} /> },
    ],
  },
  {
    title: '숫자 표현과 모델 줄이기',
    note: '가중치와 캐시를 몇 비트로 저장할지, 모델을 어떻게 가볍게 할지입니다.',
    items: [
      { id: 'quant', term: '양자화', name: 'Quantization', keys: 'quantization 양자화 비트', desc: '숫자를 더 적은 비트로 저장합니다. 나타낼 수 있는 값이 줄어 오차가 생기지만, 메모리가 줄고 계산이 빨라집니다. 아래에서 비트 수를 바꿔 보세요.', render: () => <Quant /> },
      { id: 'formats', term: 'FP32 · BF16 · FP8 · FP4 · INT4', name: '숫자 형식', keys: 'fp8 fp4 bf16 int4 e4m3 precision 정밀도', desc: '숫자 하나를 저장하는 형식입니다. 뒤의 수가 비트 수이고, FP는 소수점 방식, INT는 정수 방식입니다. FP8은 부호 1, 지수 4, 가수 3비트(E4M3)를 주로 씁니다.', render: (t) => <Formats t={t} /> },
      { id: 'scale', term: '스케일', name: '눈금 간격', keys: 'scale zero point 스케일 영점', desc: '실수를 정수 눈금에 대응시킬 때 쓰는 눈금 간격입니다. 정수와 스케일만 저장해 두면 원래 값에 가까운 실수로 되돌릴 수 있습니다.', render: (t) => <M.ScaleZP t={t} /> },
      { id: 'fp4block', term: 'NVFP4 · MXFP4', name: '블록 단위 4비트 형식', keys: 'nvfp4 mxfp4 e2m1 block scale', desc: '4비트 값을 묶음으로 나누고 묶음마다 배율을 하나씩 둡니다. NVFP4는 16개마다 FP8 배율을, MXFP4는 32개마다 2의 거듭제곱 배율을 씁니다.', render: (t) => <M.Fp4Block t={t} /> },
      { id: 'dsmla', term: 'fp8_ds_mla', name: 'MLA용 FP8 캐시 형식', keys: 'fp8_ds_mla kv-cache-dtype vllm deepseek', desc: 'vLLM에서 DeepSeek 계열 희소 MLA 모델의 KV 캐시를 FP8로 저장하는 형식 이름입니다. 토큰 하나에 656바이트를 쓰며, 그중 512바이트가 FP8 값 512개입니다.', render: (t) => <DsMla t={t} /> },
      { id: 'calib', term: 'AWQ · GPTQ', name: '보정 기반 양자화', keys: 'awq gptq calibration ptq 보정', desc: '예시 입력을 흘려 보며 어떤 가중치가 결과에 영향이 큰지 살핀 뒤, 그런 곳의 오차가 작아지도록 양자화합니다. 다시 학습하지 않고 적용합니다.', render: (t) => <M.Calib t={t} /> },
      { id: 'gguf', term: 'GGUF', name: '단일 파일 모델 형식', keys: 'gguf llama.cpp q4_k_m ggml', desc: '양자화한 가중치와 토크나이저, 설정을 파일 하나에 담는 형식입니다. 개인 컴퓨터에서 모델을 돌릴 때 널리 씁니다.', render: (t) => <M.Gguf t={t} /> },
      { id: 'lora', term: 'LoRA', name: '저랭크 어댑터', keys: 'lora low-rank adapter fine-tuning 미세조정', desc: '원래 가중치는 그대로 두고, 옆에 붙인 작은 행렬 두 개만 학습합니다. 적은 비용으로 모델을 특정 용도에 맞출 수 있습니다.', render: (t) => <M.LoRA t={t} /> },
      { id: 'distill', term: '증류', name: 'Distillation', keys: 'distillation 증류 teacher student', desc: '큰 모델이 내는 확률을 작은 모델이 따라 하도록 학습시킵니다. 작은 모델이 큰 모델의 판단을 물려받습니다.', render: (t) => <M.Distill t={t} /> },
      { id: 'prune', term: '가지치기', name: 'Pruning', keys: 'pruning 가지치기 sparsity', desc: '영향이 적은 가중치를 0으로 만들어 모델을 줄입니다. 0이 많아지면 저장과 계산을 아낄 수 있습니다.', render: (t) => <M.Prune t={t} /> },
    ],
  },
  {
    title: '여러 GPU로 나누는 방법',
    note: '모델 하나를 GPU 여러 대에 어떻게 나눠 돌릴지입니다.',
    items: [
      { id: 'tp', term: 'TP', name: '텐서 병렬', keys: 'tensor parallel 텐서 병렬', desc: '층마다 가중치 행렬을 쪼개 GPU 여러 대가 요청 하나를 함께 계산합니다. 큰 모델을 올릴 수 있지만 층마다 결과를 맞추는 통신이 필요합니다.', render: (t) => <TP t={t} /> },
      { id: 'pp', term: 'PP', name: '파이프라인 병렬', keys: 'pipeline parallel 파이프라인', desc: '층을 순서대로 묶어 GPU에 나눠 두고, 계산을 차례로 넘깁니다. 통신은 적지만 한 요청에서는 GPU가 번갈아 가며 일합니다.', render: (t) => <M.PP t={t} /> },
      { id: 'dp', term: 'DP', name: '데이터 병렬 (DP 어텐션)', keys: 'data parallel dp attention enable-dp-attention', desc: '어텐션을 GPU마다 서로 다른 요청에 대해 따로 계산합니다. KV 캐시를 여러 GPU에 복제하지 않아 메모리를 아끼고 통신도 줄어듭니다.', render: (t) => <DP t={t} /> },
      { id: 'ep', term: 'EP', name: '전문가 병렬', keys: 'expert parallel 전문가 병렬 deepep', desc: 'MoE의 전문가들을 GPU에 나눠 둡니다. 토큰은 자기가 고른 전문가가 있는 GPU로 보내졌다가 결과를 받아 돌아옵니다.', render: (t) => <EP t={t} /> },
      { id: 'combo', term: 'TEP · DEP · DTP', name: '병렬 방식 조합', keys: 'tep dep dtp dynamo', desc: '어텐션과 MoE를 각각 어떤 방식으로 나눌지의 조합 이름입니다. 예를 들어 DEP는 어텐션을 DP로, MoE를 EP로 돌리는 구성입니다.', render: (t) => <Combo t={t} /> },
      { id: 'wideep', term: 'Wide EP', name: '넓은 전문가 병렬', keys: 'wide ep wideep', desc: '전문가를 훨씬 많은 GPU에 넓게 펴는 방식입니다. GPU 하나가 맡는 전문가가 줄어 부담이 가벼워지지만, 빠른 통신망이 필요합니다.', render: (t) => <WideEP t={t} /> },
      { id: 'dcp', term: 'DCP', name: '디코드 컨텍스트 병렬', keys: 'decode context parallel dcp vllm', desc: 'KV 캐시를 토큰 순서 방향으로 잘라 GPU마다 일부 구간만 저장합니다. TP에서 같은 캐시가 GPU마다 복제되는 낭비를 줄입니다.', render: (t) => <M.DCP t={t} /> },
      { id: 'comm', term: 'All-reduce · All-to-all', name: 'GPU 사이 통신', keys: 'all-reduce all-to-all a2a 통신', desc: '여러 GPU가 결과를 주고받는 두 가지 방식입니다. TP는 값을 합쳐 나눠 갖는 all-reduce를, EP는 서로 다른 데이터를 주고받는 all-to-all을 씁니다.', render: (t) => <M.Comm t={t} /> },
    ],
  },
  {
    title: '서빙 방식',
    note: '요청을 받아 답을 내보내는 과정의 운영 기법입니다.',
    items: [
      { id: 'pd', term: '프리필 · 디코드', name: 'Prefill · Decode', keys: 'prefill decode 프리필 디코드', desc: '프리필은 프롬프트 전체를 한 번에 읽어 KV 캐시를 채우는 단계이고, 디코드는 답을 한 토큰씩 만드는 단계입니다. 둘은 성격이 달라 따로 최적화합니다.', render: (t) => <PrefillDecode t={t} /> },
      { id: 'disagg', term: 'Disagg', name: '분리형 추론', keys: 'disaggregated prefill decode 분리 disagg', desc: '프리필과 디코드를 서로 다른 작업자 묶음에서 돌립니다. 프리필이 끝나면 KV 캐시를 디코드 쪽으로 넘깁니다.', render: (t) => <Disagg t={t} /> },
      { id: 'cb', term: '연속 배칭', name: 'Continuous batching', keys: 'continuous batching 배치', desc: '여러 요청을 묶어 함께 계산하되, 하나가 끝나면 그 자리에 새 요청을 바로 넣습니다. 묶음이 다 끝나길 기다리지 않아 GPU가 쉬지 않습니다.', render: (t) => <ContBatch t={t} /> },
      { id: 'chunked', term: 'Chunked prefill', name: '프리필 나눠 넣기', keys: 'chunked prefill 청크', desc: '긴 프롬프트의 프리필을 여러 조각으로 잘라, 다른 요청의 디코드 사이사이에 끼워 넣습니다. 긴 요청 하나가 다른 답을 멈추게 하지 않습니다.', render: (t) => <M.Chunked t={t} /> },
      { id: 'paged', term: 'PagedAttention', name: '블록 단위 캐시 관리', keys: 'pagedattention paged attention vllm 페이지', desc: 'KV 캐시를 같은 크기의 블록으로 나눠, 필요할 때마다 빈 블록을 하나씩 내줍니다. 운영체제가 메모리를 페이지로 관리하는 방식과 같습니다.', render: (t) => <M.Paged t={t} /> },
      { id: 'prefix', term: '프리픽스 캐싱', name: 'Prefix caching', keys: 'prefix caching 캐싱', desc: '여러 요청의 앞부분이 같으면 그 부분의 KV 캐시를 재사용합니다. 같은 지시문이 반복될 때 프리필을 건너뜁니다.', render: (t) => <PrefixCache t={t} /> },
      { id: 'spec', term: '추측 디코딩', name: 'Speculative decoding', keys: 'speculative decoding draft eagle 추측', desc: '작고 빠른 초안 모델이 토큰 여러 개를 미리 내고, 큰 모델이 한 번에 검증합니다. MTP는 초안을 모델에 딸린 모듈이 내는 경우입니다.', render: (t) => <MTP t={t} who="작은 초안 모델" /> },
      { id: 'offload', term: 'KV 캐시 오프로딩', name: '캐시 내려 두기', keys: 'kv cache offloading tiered lmcache 오프로딩', desc: '당장 쓰지 않는 KV 캐시를 GPU에서 CPU 메모리나 SSD로 옮겨 둡니다. 대화가 이어지면 다시 계산하지 않고 꺼내 옵니다.', render: (t) => <M.Offload t={t} /> },
      { id: 'routing', term: '캐시 인식 라우팅', name: 'Cache-aware routing', keys: 'kv-aware cache-aware routing router 라우팅 dynamo', desc: '요청을, 그 대화의 캐시를 이미 가진 작업자에게 보냅니다. 캐시가 없는 곳으로 가면 프롬프트를 처음부터 다시 읽어야 합니다.', render: (t) => <M.Routing t={t} /> },
    ],
  },
  {
    title: '성능 지표',
    note: '서빙 성능을 말할 때 쓰는 숫자들입니다.',
    items: [
      { id: 'latency', term: 'TTFT · TPOT', name: '첫 토큰 시간 · 토큰당 시간', keys: 'ttft tpot itl interactivity 인터랙티비티 지연', desc: 'TTFT는 요청을 보내고 첫 토큰이 나올 때까지의 시간이고, TPOT(ITL)은 그 뒤 토큰 사이의 간격입니다. 인터랙티비티는 TPOT의 역수로, 한 사람이 느끼는 속도입니다.', render: (t) => <Latency t={t} /> },
      { id: 'tradeoff', term: '처리량', name: 'Throughput', keys: 'throughput 처리량 tok/s concurrency 동시', desc: 'GPU 하나가 모든 사용자에게 초당 내보내는 토큰 수입니다. 동시에 받는 요청을 늘리면 처리량은 오르지만 한 사람이 느끼는 속도는 떨어집니다.', render: (t) => <Tradeoff t={t} /> },
      { id: 'pareto', term: '파레토 곡선', name: 'Pareto frontier', keys: 'pareto frontier sweep 파레토', desc: '여러 설정을 재 본 결과 중, 처리량과 체감 속도 둘 다에서 자기보다 나은 설정이 없는 것들만 이은 선입니다.', render: (t) => <M.Pareto t={t} /> },
      { id: 'goodput', term: 'Goodput · SLO', name: '기준을 지킨 처리량', keys: 'goodput slo sla 굿풋', desc: 'SLO는 약속한 응답 시간이고, 굿풋은 그 기준 안에 끝난 요청만 센 처리량입니다.', render: (t) => <M.Goodput t={t} /> },
      { id: 'isl', term: 'ISL · OSL', name: '입력 길이 · 출력 길이', keys: 'isl osl input output sequence length 1k-1k', desc: '요청 하나의 입력 토큰 수와 출력 토큰 수입니다. 성능을 잴 때 "1k-1k"처럼 이 조합을 정해 두고 잽니다.', render: (t) => <M.IslOsl t={t} /> },
    ],
  },
  {
    title: '생성 설정',
    note: '확률에서 다음 토큰을 어떻게 고를지 정합니다.',
    items: [
      { id: 'temp', term: 'Temperature', name: '온도', keys: 'temperature 온도 sampling', desc: '확률을 뾰족하게 또는 평평하게 만드는 값입니다. 아래에서 값을 바꿔 보세요.', render: () => <Temperature /> },
      { id: 'topp', term: 'Top-p · Top-k', name: '후보 자르기', keys: 'top-p top-k nucleus sampling', desc: 'Top-p는 확률이 높은 순으로 더해 기준에 닿을 때까지만, Top-k는 상위 k개만 후보로 남깁니다. 가능성이 낮은 엉뚱한 토큰을 막습니다.', render: () => <TopP /> },
      { id: 'constrained', term: '구조화 출력', name: 'Constrained decoding', keys: 'structured output constrained decoding json grammar 구조화', desc: '정해진 형식에 맞는 토큰만 고를 수 있게 막아 둡니다. 답이 항상 JSON 같은 약속한 형식으로 나옵니다.', render: (t) => <M.Constrained t={t} /> },
    ],
  },
];

/* ───────── 분류 ───────── */

const ALL = new Map(GROUPS.flatMap((g) => g.items).map((i) => [i.id, i] as const));

interface Sub {
  title: string;
  ids: string[];
}

interface Category {
  id: string;
  title: string;
  note: string;
  color: string;
  subs: Sub[];
}

/** 큰 분류 6개 아래에 작은 분류를 둔다. 항목을 새로 만들면 여기의 ids에도 넣는다. */
const TAXONOMY: Category[] = [
  {
    id: 'arch',
    title: '모델 안의 기술',
    note: '모델 구조 자체에 들어 있는 장치들',
    color: C.attn,
    subs: [
      { title: '글자를 토큰으로', ids: ['bpe', 'context'] },
      { title: '어텐션', ids: ['attention', 'gqa', 'rope'] },
      { title: '어텐션을 가볍게', ids: ['kv', 'mla', 'dsa'] },
      { title: '층의 기본 부품', ids: ['norm', 'act', 'residual'] },
      { title: '전문가 혼합과 구조 변형', ids: ['moe', 'loop'] },
      { title: '출력과 생성', ids: ['softmax', 'autoreg', 'mtp'] },
    ],
  },
  {
    id: 'numbers',
    title: '숫자 표현과 모델 줄이기',
    note: '가중치와 캐시를 몇 비트로 저장할지, 모델을 어떻게 가볍게 할지',
    color: C.ff,
    subs: [
      { title: '양자화의 기본', ids: ['quant', 'scale'] },
      { title: '숫자 형식', ids: ['formats', 'fp4block', 'dsmla'] },
      { title: '양자화 도구와 파일', ids: ['calib', 'gguf'] },
      { title: '모델을 줄이고 고치기', ids: ['lora', 'distill', 'prune'] },
    ],
  },
  {
    id: 'parallel',
    title: '여러 GPU로 나누기',
    note: '모델 하나를 GPU 여러 대에 어떻게 나눠 돌릴지',
    color: C.proj,
    subs: [
      { title: '나누는 기본 방식', ids: ['tp', 'pp', 'dp', 'ep'] },
      { title: '조합과 확장', ids: ['combo', 'wideep', 'dcp'] },
      { title: 'GPU 사이 통신', ids: ['comm'] },
    ],
  },
  {
    id: 'serving',
    title: '서빙 방식',
    note: '요청을 받아 답을 내보내는 과정의 운영 기법',
    color: C.out,
    subs: [
      { title: '요청 처리 단계', ids: ['pd', 'disagg', 'chunked'] },
      { title: '여러 요청 함께 처리', ids: ['cb', 'routing'] },
      { title: '캐시 관리', ids: ['paged', 'prefix', 'offload'] },
      { title: '속도 높이기', ids: ['spec'] },
    ],
  },
  {
    id: 'metrics',
    title: '성능 지표',
    note: '서빙 성능을 말할 때 쓰는 숫자들',
    color: C.norm,
    subs: [
      { title: '속도', ids: ['latency', 'tradeoff'] },
      { title: '비교와 기준', ids: ['pareto', 'goodput', 'isl'] },
    ],
  },
  {
    id: 'sampling',
    title: '생성 설정',
    note: '확률에서 다음 토큰을 어떻게 고를지',
    color: C.emb,
    subs: [
      { title: '고르는 방식', ids: ['temp', 'topp'] },
      { title: '형식 지키기', ids: ['constrained'] },
    ],
  },
];

export const TECH_COUNT = ALL.size;

export function Techniques() {
  const t = useClock();
  const [q, setQ] = useState('');
  const [only, setOnly] = useState<string | null>(null);
  const needle = q.trim().toLowerCase();
  const match = (i: Tech) => !needle || `${i.term} ${i.name} ${i.keys} ${i.desc}`.toLowerCase().includes(needle);

  const cats = TAXONOMY.filter((c) => !only || c.id === only)
    .map((c) => ({
      ...c,
      subs: c.subs
        .map((s) => ({ title: s.title, items: s.ids.flatMap((id) => (ALL.has(id) && match(ALL.get(id)!) ? [ALL.get(id)!] : [])) }))
        .filter((s) => s.items.length),
    }))
    .filter((c) => c.subs.length);

  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className="tech">
      <div className="tech-bar">
        <p>
          모델 구조와 서빙에 나오는 용어 {TECH_COUNT}개를 그림으로 정리했습니다. 그림 속 숫자와 움직임은 개념을 보여주는 예시입니다.
        </p>
        <input
          id="tech-search"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="용어 찾기 (예: fp8, 병렬, mtp)"
          aria-label="용어 찾기"
        />
      </div>

      <div className="tech-filter" role="group" aria-label="큰 분류 고르기">
        <button type="button" className={only === null ? 'is-on' : ''} aria-pressed={only === null} onClick={() => setOnly(null)}>
          전체 <span>{TECH_COUNT}</span>
        </button>
        {TAXONOMY.map((c) => (
          <button key={c.id} type="button" className={only === c.id ? 'is-on' : ''} aria-pressed={only === c.id} onClick={() => setOnly(only === c.id ? null : c.id)}>
            <i style={{ background: c.color }} />
            {c.title} <span>{c.subs.reduce((n, s) => n + s.ids.length, 0)}</span>
          </button>
        ))}
      </div>

      <div className="tech-layout">
        <nav className="tech-toc" aria-label="분류 목차">
          {cats.map((c) => (
            <div key={c.id}>
              <button type="button" className="toc-cat" onClick={() => jump(`cat-${c.id}`)}>
                <i style={{ background: c.color }} />
                {c.title}
              </button>
              <ul>
                {c.subs.map((s, si) => (
                  <li key={s.title}>
                    <button type="button" onClick={() => jump(`sub-${c.id}-${si}`)}>
                      {s.title} <span>{s.items.length}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="tech-main">
          {cats.length === 0 && <p className="tech-empty">‘{q}’에 맞는 용어가 없습니다. 다른 낱말로 찾아보세요.</p>}
          {cats.map((c) => (
            <section key={c.id} className="tech-group" id={`cat-${c.id}`} style={{ '--cat': c.color } as React.CSSProperties}>
              <header>
                <h2>{c.title}</h2>
                <p>{c.note}</p>
              </header>
              {c.subs.map((s, si) => (
                <section key={s.title} className="tech-sub" id={`sub-${c.id}-${si}`}>
                  <h3 className="tech-sub-h">
                    {s.title} <span>{s.items.length}</span>
                  </h3>
                  <ul className="tech-cards">
                    {s.items.map((it) => (
                      <li key={it.id} className="tech-card" id={`tech-${it.id}`}>
                        <div className="tech-viz">{it.render(t)}</div>
                        <h4>
                          <span className="tech-term">{it.term}</span>
                          <span className="tech-name">{it.name}</span>
                        </h4>
                        <p>{it.desc}</p>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
