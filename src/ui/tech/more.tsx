import type { ReactNode } from 'react';
import { L } from '../../i18n';
import { C, Gpu, Line, Rect, Svg, TOK, Txt, clamp01, ease, lerp, rnd } from './kit';

/** 세부 기술 그림 (추가분). 숫자와 움직임은 개념을 보여주기 위한 예시다. */

type P = { t: number };

/* ───────── 모델 안의 기술 ───────── */

export function Attention({ t }: P) {
  const toks = L('나는|오늘|학교|에|간다', 'I|go|to|the|gym').split('|');
  const row = Math.floor(t / 1.4) % 5;
  const x0 = 96;
  const y0 = 30;
  const s = 24;
  return (
    <Svg label={L('토큰이 앞 토큰을 얼마나 참고하는지 나타낸 표', 'Grid of how much each token attends to earlier tokens')}>
      {toks.map((tok, c) => (
        <Txt key={c} x={x0 + c * s + s / 2} y={22} anchor="middle" size={9}>{tok}</Txt>
      ))}
      {toks.map((tok, r) => {
        let sum = 0;
        const w = toks.map((_, c) => (c <= r ? 0.15 + rnd(r * 11 + c * 3) : 0));
        w.forEach((v) => (sum += v));
        return (
          <g key={r} opacity={r === row ? 1 : 0.5}>
            <Txt x={x0 - 8} y={y0 + r * s + 15} anchor="end" size={9} fill={r === row ? C.lamp : C.mid}>{tok}</Txt>
            {toks.map((_, c) =>
              c <= r ? (
                <rect key={c} x={x0 + c * s + 1} y={y0 + r * s + 1} width={s - 2} height={s - 2} rx={3} fill={C.attn} opacity={0.15 + 0.85 * (w[c] / sum)} />
              ) : (
                <g key={c}>
                  <rect x={x0 + c * s + 1} y={y0 + r * s + 1} width={s - 2} height={s - 2} rx={3} fill={C.soft} />
                  <Txt x={x0 + c * s + s / 2} y={y0 + r * s + 16} anchor="middle" size={9} fill={C.dim}>×</Txt>
                </g>
              ),
            )}
          </g>
        );
      })}
      <Txt x={226} y={52} size={9}>{L('진할수록', 'Darker =')}</Txt>
      <Txt x={226} y={65} size={9}>{L('많이 참고', 'more attention')}</Txt>
      <Txt x={226} y={94} size={9} fill={C.dim}>{L('× 는 뒤 토큰:', '× = later token:')}</Txt>
      <Txt x={226} y={107} size={9} fill={C.dim}>{L('가려서 못 봄', 'masked out')}</Txt>
      <Txt x={226} y={120} size={9} fill={C.dim}>{L('(인과 마스크)', '(causal mask)')}</Txt>
      <Txt x={10} y={164} size={9}>{L('줄 하나가 토큰 하나의 참고 비율이고, 한 줄의 합은 1입니다', 'Each row: one token\'s attention weights (sum = 1)')}</Txt>
    </Svg>
  );
}

export function GQA({ t }: P) {
  const modes = [
    { name: L('일반 (MHA)', 'Standard (MHA)'), kv: 8, note: L('K·V 헤드 8개', '8 K·V heads') },
    { name: 'GQA', kv: 2, note: L('K·V 헤드 2개를 4개씩 공유', '2 K·V heads, each shared by 4') },
    { name: 'MQA', kv: 1, note: L('K·V 헤드 1개를 모두 공유', '1 K·V head shared by all') },
  ];
  const m = modes[Math.floor(t / 2.6) % 3];
  const qx = (i: number) => 22 + i * 36;
  const per = 8 / m.kv;
  return (
    <Svg label={L('질의 헤드가 키·값 헤드를 공유하는 방식', 'How query heads share key/value heads')}>
      <Txt x={10} y={16} fill={C.lamp} bold>{m.name}</Txt>
      <Txt x={310} y={16} anchor="end" size={9}>{m.note}</Txt>
      {Array.from({ length: 8 }, (_, i) => {
        const g = Math.floor(i / per);
        const kx = (qx(g * per) + qx(g * per + per - 1)) / 2 + 14;
        return (
          <g key={i}>
            <Rect x={qx(i)} y={30} w={28} h={24} fill={C.attn} op={0.85} />
            <Txt x={qx(i) + 14} y={46} anchor="middle" size={9} fill="#0b1020" bold>Q{i + 1}</Txt>
            <Line x1={qx(i) + 14} y1={54} x2={kx} y2={100} stroke={TOK[g % TOK.length]} op={0.8} />
          </g>
        );
      })}
      {Array.from({ length: m.kv }, (_, g) => {
        const xa = qx(g * per);
        const xb = qx(g * per + per - 1) + 28;
        return (
          <g key={g}>
            <Rect x={xa} y={100} w={xb - xa} h={24} fill={TOK[g % TOK.length]} op={0.85} />
            <Txt x={(xa + xb) / 2} y={116} anchor="middle" size={9} fill="#0b1020" bold>K·V {g + 1}</Txt>
          </g>
        );
      })}
      <Txt x={10} y={146} size={9}>{L(`KV 캐시 크기: 일반 대비 ${m.kv}/8`, `KV cache size: ${m.kv}/8 of MHA`)}</Txt>
      <Txt x={10} y={161} size={9} fill={C.dim}>{L('질의 헤드는 그대로 두고 저장할 K·V만 줄입니다', 'Query heads stay; only the stored K·V heads shrink')}</Txt>
    </Svg>
  );
}

export function RoPE({ t }: P) {
  const pos = Math.floor(t / 1.1) % 8;
  const smoothPos = pos + ease(((t / 1.1) % 1) * 3 - 2);
  const freqs = [0.78, 0.33, 0.12];
  const names = [L('빠르게 도는 쌍', 'Fast pair'), L('중간', 'Medium'), L('느리게 도는 쌍', 'Slow pair')];
  return (
    <Svg label={L('위치에 따라 벡터의 숫자 쌍을 회전시키는 모습', 'Rotating pairs of vector values by position')}>
      {freqs.map((f, k) => {
        const cx = 58 + k * 102;
        const a = smoothPos * f;
        return (
          <g key={k}>
            <circle cx={cx} cy={72} r={36} fill={C.soft} stroke={C.line} />
            <Line x1={cx} y1={72} x2={cx + 32} y2={72} stroke={C.dim} dash />
            <Line x1={cx} y1={72} x2={cx + 32 * Math.cos(a)} y2={72 - 32 * Math.sin(a)} stroke={C.lamp} w={2} />
            <circle cx={cx + 32 * Math.cos(a)} cy={72 - 32 * Math.sin(a)} r={3.5} fill={C.lamp} />
            <Txt x={cx} y={126} anchor="middle" size={9}>{names[k]}</Txt>
          </g>
        );
      })}
      <Txt x={10} y={16} fill={C.ink} bold mono>{L(`위치 ${pos}`, `Position ${pos}`)}</Txt>
      <Txt x={10} y={148} size={9}>{L('위치만큼 각도를 돌립니다. 두 토큰의 각도 차이가 곧 거리입니다', 'Rotate by position; the angle gap = relative distance')}</Txt>
      <Txt x={10} y={162} size={9} fill={C.dim}>{L('따로 더하는 위치 벡터 없이 어텐션 안에서 순서를 알게 됩니다', 'Attention sees order without an added position vector')}</Txt>
    </Svg>
  );
}

export function Norm({ t }: P) {
  const v = [2.6, -1.2, 0.4, 3.1, -2.2, 0.9, -0.3, 1.5];
  const rms = Math.sqrt(v.reduce((s, x) => s + x * x, 0) / v.length);
  const ph = ease(0.5 + 0.5 * Math.sin(t * 1.3) * 1.4);
  const k = lerp(1, 1 / rms, ph);
  return (
    <Svg label={L('값의 크기를 고르게 맞추는 정규화', 'Normalization that evens out value magnitudes')}>
      <Line x1={20} y1={76} x2={300} y2={76} />
      <Line x1={20} y1={76 - 20} x2={300} y2={76 - 20} dash op={0.5} />
      <Line x1={20} y1={76 + 20} x2={300} y2={76 + 20} dash op={0.5} />
      <Txt x={304} y={59} size={8} fill={C.dim}>+1</Txt>
      <Txt x={304} y={99} size={8} fill={C.dim}>−1</Txt>
      {v.map((x, i) => {
        const h = x * k * 20;
        return <Rect key={i} x={34 + i * 33} y={h >= 0 ? 76 - h : 76} w={20} h={Math.abs(h)} fill={x >= 0 ? C.attn : C.ff} op={0.9} />;
      })}
      <Txt x={20} y={150} size={9} mono>{L(`크기 평균(RMS) ${(rms * k).toFixed(2)}`, `RMS ${(rms * k).toFixed(2)}`)}</Txt>
      <Txt x={160} y={150} size={9} fill={C.lamp}>{ph > 0.5 ? L('정규화 뒤', 'After norm') : L('정규화 전', 'Before norm')}</Txt>
      <Txt x={20} y={164} size={9} fill={C.dim}>{L('모양은 그대로 두고 전체 크기만 1 근처로 맞춥니다 (RMSNorm)', 'Shape kept; overall scale brought near 1 (RMSNorm)')}</Txt>
    </Svg>
  );
}

export function Activation({ t }: P) {
  const X = (x: number) => 160 + x * 34;
  const Y = (y: number) => 112 - y * 24;
  const relu = (x: number) => Math.max(0, x);
  const gelu = (x: number) => 0.5 * x * (1 + Math.tanh(Math.sqrt(2 / Math.PI) * (x + 0.044715 * x ** 3)));
  const silu = (x: number) => x / (1 + Math.exp(-x));
  const curve = (f: (x: number) => number) =>
    Array.from({ length: 81 }, (_, i) => {
      const x = -4 + i * 0.1;
      return `${X(x).toFixed(1)},${Y(f(x)).toFixed(1)}`;
    }).join(' ');
  const mx = 3.6 * Math.sin(t * 0.7);
  return (
    <Svg label={L('활성 함수 세 가지의 모양', 'Shapes of three activation functions')}>
      <Line x1={X(-4)} y1={Y(0)} x2={X(4)} y2={Y(0)} />
      <Line x1={X(0)} y1={Y(4)} x2={X(0)} y2={Y(-0.6)} />
      <polyline points={curve(relu)} fill="none" stroke={C.mid} strokeWidth={1.4} />
      <polyline points={curve(gelu)} fill="none" stroke={C.attn} strokeWidth={1.6} />
      <polyline points={curve(silu)} fill="none" stroke={C.ff} strokeWidth={1.6} />
      <Line x1={X(mx)} y1={Y(4)} x2={X(mx)} y2={Y(-0.6)} stroke={C.lamp} dash />
      <circle cx={X(mx)} cy={Y(gelu(mx))} r={3.5} fill={C.attn} />
      <Txt x={24} y={30} size={9} fill={C.mid}>{L('ReLU: 음수는 0', 'ReLU: negatives → 0')}</Txt>
      <Txt x={24} y={44} size={9} fill={C.attn}>GELU</Txt>
      <Txt x={24} y={58} size={9} fill={C.ff}>{L('SiLU (SwiGLU에 쓰임)', 'SiLU (used in SwiGLU)')}</Txt>
      <Txt x={24} y={150} size={9} mono>{L(`입력 ${mx.toFixed(1)} → GELU ${gelu(mx).toFixed(2)}`, `Input ${mx.toFixed(1)} → GELU ${gelu(mx).toFixed(2)}`)}</Txt>
      <Txt x={24} y={164} size={9} fill={C.dim}>{L('이 꺾임이 없으면 층을 아무리 쌓아도 한 층과 같습니다', 'Without this bend, many layers collapse into one')}</Txt>
    </Svg>
  );
}

export function Residual({ t }: P) {
  const ph = (t / 2.8) % 1;
  const along = (a: number, b: number, x: number) => lerp(a, b, clamp01(x));
  return (
    <Svg label={L('계산 결과에 원래 값을 더하는 잔차 연결', 'Residual connection adding the input back to the output')}>
      <Line x1={20} y1={96} x2={300} y2={96} stroke={C.line} w={1.6} />
      <path d="M52,96 L52,40 Q52,30 62,30 L238,30 Q248,30 248,40 L248,84" fill="none" stroke={C.lamp} strokeWidth={1.6} />
      <Rect x={110} y={78} w={86} h={36} fill={C.ff} op={0.85} r={6} />
      <Txt x={153} y={100} anchor="middle" fill="#0b1020" bold>{L('f (층의 계산)', 'f (layer)')}</Txt>
      <circle cx={248} cy={96} r={11} fill="#0d1220" stroke={C.ink} strokeWidth={1.4} />
      <Txt x={248} y={100.5} anchor="middle" fill={C.ink} bold size={13}>+</Txt>
      <circle cx={along(20, 248, ph * 1.6)} cy={96} r={4} fill={C.ff} opacity={ph < 0.62 ? 1 : 0} />
      {ph > 0.06 && ph < 0.62 && (
        <circle
          cx={ph < 0.2 ? 52 : ph < 0.5 ? lerp(52, 248, (ph - 0.2) / 0.3) : 248}
          cy={ph < 0.2 ? lerp(96, 30, (ph - 0.06) / 0.14) : ph < 0.5 ? 30 : lerp(30, 96, (ph - 0.5) / 0.12)}
          r={4}
          fill={C.lamp}
        />
      )}
      {ph >= 0.62 && <circle cx={lerp(248, 300, (ph - 0.62) / 0.38)} cy={96} r={5} fill={C.out} />}
      <Txt x={20} y={116} size={9} mono>x</Txt>
      <Txt x={150} y={22} anchor="middle" size={9} fill={C.lamp}>{L('x 를 그대로 건너보냄', 'x skips ahead unchanged')}</Txt>
      <Txt x={300} y={116} anchor="end" size={9} mono fill={C.out}>x + f(x)</Txt>
      <Txt x={20} y={148} size={9}>{L('층은 값을 새로 만들지 않고 원래 값에 조금 보탭니다', 'A layer adds a little to x instead of replacing it')}</Txt>
      <Txt x={20} y={162} size={9} fill={C.dim}>{L('덕분에 수십 층을 쌓아도 정보가 사라지지 않습니다', 'So info survives even through dozens of layers')}</Txt>
    </Svg>
  );
}

export function BPE({ t }: P) {
  const steps = [
    ['u', 'n', 'b', 'e', 'l', 'i', 'e', 'v', 'a', 'b', 'l', 'e'],
    ['un', 'b', 'e', 'l', 'i', 'e', 'v', 'a', 'b', 'l', 'e'],
    ['un', 'b', 'e', 'l', 'i', 'e', 'v', 'able'],
    ['un', 'bel', 'iev', 'able'],
    ['un', 'believ', 'able'],
  ];
  const k = Math.min(steps.length - 1, Math.floor(((t / 1.3) % (steps.length + 1.5))));
  let x = 12;
  // 조각이 많을 때도 그림 폭 안에 들어오도록 글자 폭을 줄인다
  const unit = Math.min(17, (296 - steps[k].length * 12) / 12);
  return (
    <Svg label={L('글자를 자주 붙는 조각으로 합쳐 가는 과정', 'Merging characters into frequent pieces')}>
      <Txt x={12} y={20} size={9}>{L('단어', 'Word')}</Txt>
      <Txt x={44} y={20} fill={C.ink} mono bold>unbelievable</Txt>
      {steps[k].map((piece, i) => {
        const w = piece.length * unit + 8;
        const cx = x;
        x += w + 4;
        return (
          <g key={`${k}-${i}`}>
            <Rect x={cx} y={46} w={w} h={30} fill={TOK[i % TOK.length]} op={0.85} r={5} />
            <Txt x={cx + w / 2} y={66} anchor="middle" size={13} fill="#0b1020" bold mono>{piece}</Txt>
          </g>
        );
      })}
      <Txt x={12} y={102} size={9} mono fill={C.lamp}>{L(`조각 ${steps[k].length}개`, `${steps[k].length} pieces`)}</Txt>
      <Txt x={12} y={134} size={9}>{L('글자 하나씩에서 출발해, 자주 붙어 나오는 쌍을 하나로 합칩니다', 'Start from single chars; merge the most frequent pair')}</Txt>
      <Txt x={12} y={148} size={9}>{L('남은 조각 하나하나가 토큰이고, 조각마다 번호가 있습니다', 'Each remaining piece is a token with its own ID')}</Txt>
      <Txt x={12} y={162} size={9} fill={C.dim}>{L('처음 보는 단어도 아는 조각들로 나눠 표현할 수 있습니다', 'Unseen words can still be split into known pieces')}</Txt>
    </Svg>
  );
}

export function LoopT({ t }: P) {
  const ph = (t / 5) % 1;
  // 경로: 앞 → 순환 1회 → 되돌아감 → 순환 2회 → 뒤
  let x = 0;
  let y = 60;
  if (ph < 0.18) x = lerp(10, 112, ph / 0.18);
  else if (ph < 0.4) x = lerp(112, 208, (ph - 0.18) / 0.22);
  else if (ph < 0.56) {
    const u = (ph - 0.4) / 0.16;
    x = lerp(208, 112, u);
    y = 60 + 44 * Math.sin(Math.PI * u);
  } else if (ph < 0.78) x = lerp(112, 208, (ph - 0.56) / 0.22);
  else x = lerp(208, 310, (ph - 0.78) / 0.22);
  const pass = ph < 0.4 ? 1 : ph < 0.78 ? 2 : 2;
  return (
    <Svg label={L('같은 층 묶음을 두 번 지나가는 순환 구조', 'Loop structure passing through the same layers twice')}>
      <Line x1={10} y1={60} x2={310} y2={60} />
      <Rect x={24} y={40} w={70} h={40} fill={C.soft} stroke={C.line} r={6} />
      <Txt x={59} y={64} anchor="middle" size={9}>{L('앞 층들', 'Early layers')}</Txt>
      <Rect x={112} y={34} w={96} h={52} fill={C.attn} op={0.85} r={6} />
      <Txt x={160} y={58} anchor="middle" fill="#0b1020" bold>{L('순환 구간', 'Loop block')}</Txt>
      <Txt x={160} y={72} anchor="middle" size={9} fill="#0b1020">{L('같은 가중치', 'Shared weights')}</Txt>
      <Rect x={226} y={40} w={70} h={40} fill={C.soft} stroke={C.line} r={6} />
      <Txt x={261} y={64} anchor="middle" size={9}>{L('뒤 층들', 'Late layers')}</Txt>
      <path d="M208,86 Q208,108 188,108 L132,108 Q112,108 112,86" fill="none" stroke={C.lamp} strokeWidth={1.6} />
      <path d="M108,92 L112,84 L116,92 Z" fill={C.lamp} />
      <circle cx={x} cy={y} r={5} fill={TOK[0]} />
      <Txt x={160} y={124} anchor="middle" size={9} fill={C.lamp} mono>{ph < 0.18 ? '' : ph < 0.78 ? L(`${pass}번째 통과`, `${pass === 1 ? '1st' : '2nd'} pass`) : L('2번 통과 완료', '2 passes done')}</Txt>
      <Txt x={10} y={148} size={9}>{L('층을 더 쌓는 대신 같은 층을 한 번 더 지나게 합니다', 'Instead of adding layers, reuse the same ones again')}</Txt>
      <Txt x={10} y={162} size={9} fill={C.dim}>{L('파라미터는 그대로인데 계산 깊이는 깊어집니다', 'Same parameters, but deeper computation')}</Txt>
    </Svg>
  );
}

export function Context({ t }: P) {
  const total = 24;
  const win = 11;
  const end = win + (Math.floor(t / 0.55) % (total - win + 1));
  return (
    <Svg label={L('모델이 한 번에 볼 수 있는 토큰 범위', 'Range of tokens the model can see at once')}>
      {Array.from({ length: total }, (_, i) => {
        const inWin = i < end && i >= end - win;
        const gone = i < end - win;
        const future = i >= end;
        return (
          <rect key={i} x={10 + i * 12.5} y={44} width={10.5} height={26} rx={2.5} fill={inWin ? C.attn : gone ? C.soft : 'none'} stroke={future ? C.line : 'none'} strokeDasharray={future ? '2 2' : undefined} opacity={inWin ? 0.9 : 1} />
        );
      })}
      <rect x={10 + (end - win) * 12.5 - 2} y={38} width={win * 12.5 + 2} height={38} rx={5} fill="none" stroke={C.lamp} strokeWidth={1.4} />
      <Txt x={10 + (end - win) * 12.5} y={30} size={9} fill={C.lamp}>{L(`컨텍스트 창 (토큰 ${win}개)`, `Context window (${win} tokens)`)}</Txt>
      <Txt x={10} y={98} size={9} fill={C.dim}>{L('흐린 칸: 창 밖으로 밀려나 더는 보지 못함', 'Faded: pushed out of the window, no longer seen')}</Txt>
      <Txt x={10} y={126} size={9}>{L('실제 창은 수만~수십만 토큰입니다', 'Real windows: tens to hundreds of thousands of tokens')}</Txt>
      <Txt x={10} y={140} size={9}>{L('창이 길수록 KV 캐시가 커져 메모리를 많이 씁니다', 'Longer windows mean a bigger KV cache and more memory')}</Txt>
    </Svg>
  );
}

export function Softmax({ t }: P) {
  const labels = ['Paris', 'the', 'a', 'located', 'Lyon'];
  const z = [3.0, 2.1, 1.4, 0.9, 0.3];
  const ex = z.map(Math.exp);
  const sum = ex.reduce((a, b) => a + b, 0);
  const ph = ease(0.5 + 0.7 * Math.sin(t * 1.1));
  return (
    <Svg label={L('점수를 확률로 바꾸는 과정', 'Turning logits into probabilities')}>
      <Txt x={78} y={16} size={9} fill={ph < 0.5 ? C.lamp : C.dim}>{L('점수 (logit)', 'Logits')}</Txt>
      <Txt x={196} y={16} size={9} fill={ph >= 0.5 ? C.lamp : C.dim}>{L('확률 (softmax 뒤)', 'Probability (softmax)')}</Txt>
      {labels.map((l, i) => {
        const p = ex[i] / sum;
        return (
          <g key={l}>
            <Txt x={70} y={36 + i * 22} anchor="end" mono fill={C.ink}>{l}</Txt>
            <Rect x={78} y={26 + i * 22} w={(z[i] / 3) * 92} h={13} fill={C.proj} op={0.4 + 0.5 * (1 - ph)} />
            <Txt x={82 + (z[i] / 3) * 92} y={36 + i * 22} size={9} mono>{z[i].toFixed(1)}</Txt>
            <Rect x={196} y={26 + i * 22} w={p * 170} h={13} fill={C.out} op={0.4 + 0.5 * ph} />
            <Txt x={200 + p * 170} y={36 + i * 22} size={9} mono>{Math.round(p * 100)}%</Txt>
          </g>
        );
      })}
      <Txt x={10} y={148} size={9} mono>{L('확률 = exp(점수) ÷ 모든 exp(점수)의 합', 'prob = exp(logit) ÷ sum of all exp(logit)')}</Txt>
      <Txt x={10} y={162} size={9} fill={C.dim}>{L('점수 차이가 조금만 나도 확률 차이는 크게 벌어집니다', 'A small logit gap becomes a large probability gap')}</Txt>
    </Svg>
  );
}

export function AutoReg({ t }: P) {
  const n = 2 + (Math.floor(t / 1.5) % 6);
  const ph = (t / 1.5) % 1;
  return (
    <Svg label={L('만든 토큰을 다시 입력에 붙여 다음 토큰을 만드는 반복', 'Loop that appends each generated token to the input')}>
      {Array.from({ length: n }, (_, i) => (
        <Rect key={i} x={12 + i * 30} y={24} w={25} h={20} fill={i >= 2 ? C.out : C.soft} stroke={i >= 2 ? C.out : C.line} op={i >= 2 ? 0.8 : 1} />
      ))}
      <Rect x={12 + n * 30} y={24} w={25} h={20} stroke={C.lamp} dash op={ph > 0.6 ? 1 : 0.3} />
      <Txt x={12} y={16} size={9}>{L(`지금까지의 토큰 (입력 2개 + 만든 ${n - 2}개)`, `Tokens so far (2 input + ${n - 2} generated)`)}</Txt>
      <Line x1={24} y1={44} x2={24} y2={74} stroke={C.line} />
      <Line x1={24} y1={74} x2={110} y2={74} stroke={C.line} />
      <Rect x={110} y={58} w={100} h={34} fill={C.attn} op={0.5 + 0.4 * Math.sin(Math.PI * clamp01(ph * 1.6))} r={6} />
      <Txt x={160} y={79} anchor="middle" fill="#0b1020" bold>{L('모델 한 번 통과', 'One model pass')}</Txt>
      <Line x1={210} y1={74} x2={24.5 + n * 30} y2={74} stroke={C.lamp} op={ph > 0.5 ? 1 : 0.3} />
      <Line x1={24.5 + n * 30} y1={74} x2={24.5 + n * 30} y2={46} stroke={C.lamp} op={ph > 0.5 ? 1 : 0.3} />
      <Txt x={12} y={120} size={9}>{L('토큰 하나를 만들 때마다 모델을 처음부터 끝까지 한 번 지나갑니다', 'Each new token takes one full pass through the model')}</Txt>
      <Txt x={12} y={134} size={9}>{L('만든 토큰은 입력 끝에 붙어 다음 토큰의 재료가 됩니다', 'Each output token is appended as the next input')}</Txt>
      <Txt x={12} y={152} size={9} fill={C.dim}>{L('답이 길수록 통과 횟수가 늘어 시간이 걸리는 이유입니다', 'Why longer answers take more passes and more time')}</Txt>
    </Svg>
  );
}

/* ───────── 숫자 표현과 양자화 ───────── */

export function ScaleZP({ t }: P) {
  const scale = 0.16;
  const X = (v: number) => 160 + v * 118;
  const pts = [0, 1, 2, 3].map((k) => 1.05 * Math.sin(t * 0.45 + k * 1.7));
  return (
    <Svg label={L('실수를 정수 눈금에 대응시키는 양자화', 'Quantization mapping real values onto an integer grid')}>
      <Txt x={10} y={18} size={9}>{L('원래 값 (실수)', 'Original values (real numbers)')}</Txt>
      <Line x1={X(-1.2)} y1={36} x2={X(1.2)} y2={36} />
      <Txt x={10} y={130} size={9}>{L('저장하는 값 (4비트 정수 −8 ~ 7)', 'Stored values (4-bit ints −8 to 7)')}</Txt>
      <Line x1={X(-1.2)} y1={104} x2={X(1.2)} y2={104} />
      {Array.from({ length: 16 }, (_, i) => {
        const q = i - 8;
        return (
          <g key={i}>
            <Line x1={X(q * scale)} y1={99} x2={X(q * scale)} y2={109} stroke={C.mid} />
            {q % 4 === 0 && <Txt x={X(q * scale)} y={120} anchor="middle" size={8} mono fill={C.dim}>{q}</Txt>}
          </g>
        );
      })}
      {pts.map((v, k) => {
        const q = Math.max(-8, Math.min(7, Math.round(v / scale)));
        return (
          <g key={k}>
            <Line x1={X(v)} y1={36} x2={X(q * scale)} y2={104} stroke={TOK[k]} op={0.8} />
            <circle cx={X(v)} cy={36} r={4} fill={TOK[k]} />
            <circle cx={X(q * scale)} cy={104} r={4} fill={TOK[k]} />
          </g>
        );
      })}
      <Txt x={10} y={150} size={9} mono fill={C.lamp}>{L('정수 = 반올림(실수 ÷ 스케일)', 'int = round(real ÷ scale)')}</Txt>
      <Txt x={10} y={164} size={9} fill={C.dim}>{L('스케일(눈금 간격) 하나만 같이 저장하면 다시 실수로 되돌립니다', 'Store one scale (step size) to map back to reals')}</Txt>
    </Svg>
  );
}

export function Fp4Block({ t }: P) {
  const hi = Math.floor(t / 2.2) % 2;
  const cell = (x: number, y: number, k: number, on: boolean) => (
    <rect key={k} x={x} y={y} width={7} height={14} rx={1.5} fill={C.ff} opacity={on ? 0.35 + 0.6 * rnd(k) : 0.3} />
  );
  return (
    <Svg label={L('4비트 값 여러 개가 스케일 하나를 나눠 쓰는 블록 형식', 'Block formats where many 4-bit values share one scale')}>
      <Txt x={10} y={16} fill={hi === 0 ? C.lamp : C.ink} bold mono>NVFP4</Txt>
      <Txt x={64} y={16} size={9}>{L('값 16개마다 FP8 스케일 하나', 'One FP8 scale per 16 values')}</Txt>
      {Array.from({ length: 16 }, (_, i) => cell(10 + i * 8.6, 24, i, hi === 0))}
      <Rect x={152} y={24} w={30} h={14} fill={C.lamp} op={hi === 0 ? 1 : 0.4} />
      <Txt x={167} y={34.5} anchor="middle" size={8} fill="#1b1508" bold>{L('스케일', 'scale')}</Txt>
      <Txt x={10} y={54} size={9} mono fill={C.dim}>{L('값 하나에 평균 4.5비트', '4.5 bits per value on average')}</Txt>
      <Txt x={10} y={84} fill={hi === 1 ? C.lamp : C.ink} bold mono>MXFP4</Txt>
      <Txt x={64} y={84} size={9}>{L('값 32개마다 2의 거듭제곱 스케일 하나', 'One power-of-2 scale per 32 values')}</Txt>
      {Array.from({ length: 32 }, (_, i) => cell(10 + i * 8.6, 92, i + 40, hi === 1))}
      <Rect x={288} y={92} w={24} h={14} fill={C.norm} op={hi === 1 ? 1 : 0.4} />
      <Txt x={300} y={102.5} anchor="middle" size={8} fill="#1b1508" bold>2ⁿ</Txt>
      <Txt x={10} y={122} size={9} mono fill={C.dim}>{L('값 하나에 평균 4.25비트', '4.25 bits per value on average')}</Txt>
      <Txt x={10} y={146} size={9}>{L('4비트만으로는 범위가 좁아, 묶음마다 배율을 따로 둡니다', 'FP4 range is narrow, so each block gets its own scale')}</Txt>
      <Txt x={10} y={160} size={9} fill={C.dim}>{L('묶음이 작고 배율이 세밀할수록 오차가 줄지만 자리를 더 씁니다', 'Smaller blocks, finer scales: less error, more bits')}</Txt>
    </Svg>
  );
}

export function Calib({ t }: P) {
  const mode = Math.floor(t / 2.6) % 2;
  const ph = ease(((t / 2.6) % 1) * 2.5);
  return (
    <Svg label={L('보정 데이터를 써서 중요한 가중치의 오차를 줄이는 양자화', 'Quantization that uses calibration data to cut error on important weights')}>
      <Txt x={10} y={16} fill={C.lamp} bold>{mode === 0 ? L('그냥 반올림', 'Plain rounding') : L('보정 데이터를 써서 양자화', 'Quantize with calibration data')}</Txt>
      <Txt x={10} y={34} size={9}>{L('가중치 (★ 는 실제 입력에서 영향이 큰 것)', 'Weights (★ = large impact on real inputs)')}</Txt>
      {Array.from({ length: 12 }, (_, i) => {
        const w = 0.25 + rnd(i * 7 + 1) * 0.75;
        const important = [1, 4, 5, 9].includes(i);
        const naive = 0.3 + rnd(i * 13 + 5) * 0.5;
        const err = mode === 0 ? naive : important ? naive * 0.18 : naive * 1.05;
        const x = 16 + i * 25;
        return (
          <g key={i}>
            <Rect x={x} y={91 - w * 40} w={16} h={w * 40} fill={important ? C.attn : C.mid} op={0.85} />
            {important && <Txt x={x + 8} y={91 - w * 40 - 4} anchor="middle" size={9} fill={C.attn}>★</Txt>}
            <Rect x={x} y={103} w={16} h={err * 32 * ph} fill={important ? C.bad : C.dim} op={0.9} />
          </g>
        );
      })}
      <Line x1={12} y1={97} x2={312} y2={97} />
      <Txt x={10} y={140} size={9}>{L('아래 막대: 양자화로 생긴 오차', 'Lower bars: quantization error')}</Txt>
      <Txt x={10} y={156} size={9} fill={C.dim}>{L('AWQ·GPTQ는 예시 입력을 흘려 보고, 중요한 곳의 오차부터 줄입니다', 'AWQ·GPTQ run sample inputs; key weights get less error')}</Txt>
    </Svg>
  );
}

export function Gguf({ t }: P) {
  const hi = Math.floor(t / 1.5) % 3;
  const parts = [
    { name: L('설정·메타데이터', 'Metadata'), w: 70, c: C.proj },
    { name: L('토크나이저', 'Tokenizer'), w: 62, c: C.emb },
    { name: L('양자화된 가중치 (예: Q4_K_M)', 'Quant. weights (e.g. Q4_K_M)'), w: 160, c: C.ff },
  ];
  let x = 12;
  return (
    <Svg label={L('모델 실행에 필요한 것을 한 파일에 담는 형식', 'File format bundling everything needed to run a model')}>
      <Txt x={12} y={20} fill={C.ink} bold mono>model.gguf</Txt>
      <Rect x={8} y={30} w={304} h={58} stroke={C.line} r={8} />
      {parts.map((p, i) => {
        const cx = x;
        x += p.w + 4;
        return (
          <g key={p.name}>
            <Rect x={cx} y={38} w={p.w} h={42} fill={p.c} op={i === hi ? 0.95 : 0.55} r={5} />
            <Txt x={cx + p.w / 2} y={63} anchor="middle" size={i === 2 ? 9 : 8.5} fill="#0b1020" bold>{p.name}</Txt>
          </g>
        );
      })}
      <Txt x={12} y={112} size={9}>{L('파일 하나만 있으면 바로 실행할 수 있게 묶은 형식입니다', 'One file holding everything needed to run the model')}</Txt>
      <Txt x={12} y={126} size={9}>{L('주로 개인 컴퓨터에서 llama.cpp 계열 프로그램으로 돌릴 때 씁니다', 'Mostly used with llama.cpp-based apps on local machines')}</Txt>
      <Txt x={12} y={146} size={9} fill={C.dim}>{L('Q4, Q5, Q8 같은 이름은 가중치를 몇 비트로 줄였는지를 뜻합니다', 'Q4, Q5, Q8 etc. give the bits per weight')}</Txt>
    </Svg>
  );
}

export function LoRA({ t }: P) {
  const glow = 0.6 + 0.4 * Math.sin(t * 2.2);
  return (
    <Svg label={L('큰 행렬은 두고 작은 행렬 두 개만 학습하는 방식', 'Freezing the big matrix and training two small ones')}>
      <Rect x={16} y={20} w={84} h={84} fill={C.mid} op={0.35} r={4} />
      <Txt x={58} y={60} anchor="middle" fill={C.ink} bold>W</Txt>
      <Txt x={58} y={74} anchor="middle" size={9}>{L('그대로 둠', 'Frozen')}</Txt>
      <Txt x={116} y={66} anchor="middle" size={16} fill={C.ink}>+</Txt>
      <Rect x={134} y={20} w={14} h={84} fill={C.lamp} op={glow} r={3} />
      <Txt x={141} y={118} anchor="middle" size={9} fill={C.lamp} bold>A</Txt>
      <Txt x={162} y={66} anchor="middle" size={12} fill={C.ink}>×</Txt>
      <Rect x={176} y={55} w={84} h={14} fill={C.lamp} op={glow} r={3} />
      <Txt x={218} y={84} anchor="middle" size={9} fill={C.lamp} bold>B</Txt>
      <Txt x={270} y={40} size={9} fill={C.lamp}>{L('이 둘만', 'Only A·B')}</Txt>
      <Txt x={270} y={52} size={9} fill={C.lamp}>{L('학습', 'trained')}</Txt>
      <Txt x={16} y={140} size={9} mono>{L('W: 768 × 768 = 589,824개', 'W: 768 × 768 = 589,824 params')}</Txt>
      <Txt x={16} y={154} size={9} mono fill={C.lamp}>{L('A·B (랭크 8): 768 × 8 × 2 = 12,288개', 'A·B (rank 8): 768 × 8 × 2 = 12,288 params')}</Txt>
    </Svg>
  );
}

export function Distill({ t }: P) {
  const ph = ease(((t / 5) % 1) * 1.3);
  const teacher = [0.52, 0.22, 0.12, 0.09, 0.05];
  const start = [0.2, 0.2, 0.2, 0.2, 0.2];
  return (
    <Svg label={L('큰 모델의 답 분포를 작은 모델이 따라 배우는 증류', 'Distillation: a small model learns a large model\'s output distribution')}>
      <Rect x={10} y={22} w={84} h={70} fill={C.attn} op={0.8} r={8} />
      <Txt x={52} y={54} anchor="middle" fill="#0b1020" bold>{L('큰 모델', 'Large model')}</Txt>
      <Txt x={52} y={68} anchor="middle" size={9} fill="#0b1020">{L('(선생)', '(teacher)')}</Txt>
      <Rect x={244} y={38} w={62} h={42} fill={C.out} op={0.8} r={8} />
      <Txt x={275} y={57} anchor="middle" size={9} fill="#0b1020" bold>{L('작은 모델', 'Small model')}</Txt>
      <Txt x={275} y={70} anchor="middle" size={9} fill="#0b1020">{L('(학생)', '(student)')}</Txt>
      {teacher.map((p, i) => {
        const s = lerp(start[i], p, ph);
        return (
          <g key={i}>
            <Rect x={110 + i * 12} y={86 - p * 110} w={9} h={p * 110} fill={C.attn} />
            <Rect x={176 + i * 12} y={86 - s * 110} w={9} h={s * 110} fill={C.out} />
          </g>
        );
      })}
      <Line x1={106} y1={87} x2={238} y2={87} />
      <Txt x={110} y={100} size={8} fill={C.attn}>{L('선생의 확률', 'Teacher probs')}</Txt>
      <Txt x={176} y={100} size={8} fill={C.out}>{L('학생의 확률', 'Student probs')}</Txt>
      <Txt x={10} y={132} size={9}>{L('정답 하나가 아니라 선생이 낸 확률 전체를 따라 하도록 가르칩니다', 'Mimic the teacher\'s full distribution, not one answer')}</Txt>
      <Txt x={10} y={148} size={9} fill={C.dim}>{L('학생은 훨씬 작지만 선생과 비슷하게 답하게 됩니다', 'Far smaller student, but it answers like the teacher')}</Txt>
    </Svg>
  );
}

export function Prune({ t }: P) {
  const th = 0.05 + 0.6 * (0.5 + 0.5 * Math.sin(t * 0.8 - 1.5));
  let zero = 0;
  const cells: ReactNode[] = [];
  for (let r = 0; r < 6; r++)
    for (let c = 0; c < 14; c++) {
      const v = rnd(r * 31 + c * 7 + 3);
      const cut = v < th;
      if (cut) zero++;
      cells.push(<rect key={`${r}-${c}`} x={14 + c * 21} y={14 + r * 17} width={18} height={14} rx={2.5} fill={cut ? 'none' : C.ff} stroke={cut ? C.line : 'none'} opacity={cut ? 1 : 0.3 + 0.7 * v} />);
    }
  return (
    <Svg label={L('값이 작은 가중치를 0으로 만드는 가지치기', 'Pruning: setting small weights to zero')}>
      {cells}
      <Txt x={14} y={134} size={9} mono fill={C.lamp}>{L(`0으로 만든 비율 ${Math.round((zero / 84) * 100)}%`, `Zeroed: ${Math.round((zero / 84) * 100)}%`)}</Txt>
      <Txt x={14} y={148} size={9}>{L('크기가 작아 영향이 적은 가중치부터 0으로 만듭니다', 'Zero out small, low-impact weights first')}</Txt>
      <Txt x={14} y={162} size={9} fill={C.dim}>{L('너무 많이 지우면 품질이 떨어져 다시 학습해 보완합니다', 'Prune too much and quality drops; retrain to recover')}</Txt>
    </Svg>
  );
}

/* ───────── 여러 GPU로 나누는 방법 ───────── */

const GX = (i: number) => 14 + i * 76;

export function PP({ t }: P) {
  const ph = (t / 3.2) % 1;
  const stage = Math.min(3, Math.floor(ph * 4));
  return (
    <Svg label={L('층을 순서대로 GPU에 나눠 차례로 지나가는 파이프라인 병렬', 'Pipeline parallelism: layers split across GPUs in order')}>
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <Gpu x={GX(i)} y={40} w={64} h={58} name={`GPU ${i + 1}`} lit={i === stage ? 1 : 0} color={C.lamp} />
          <Rect x={GX(i) + 8} y={50} w={48} h={38} fill={C.attn} op={0.8} />
          <Txt x={GX(i) + 32} y={66} anchor="middle" size={9} fill="#0b1020" bold>{L('층', 'Layers')}</Txt>
          <Txt x={GX(i) + 32} y={80} anchor="middle" size={9} fill="#0b1020" bold mono>{i * 3 + 1}–{i * 3 + 3}</Txt>
          {i < 3 && <Line x1={GX(i) + 64} y1={69} x2={GX(i + 1)} y2={69} stroke={C.lamp} />}
        </g>
      ))}
      <circle cx={lerp(GX(0) + 32, GX(3) + 32, ph)} cy={26} r={5} fill={TOK[0]} />
      <Txt x={160} y={132} anchor="middle" size={9}>{L('앞쪽 층은 GPU 1, 그다음 층은 GPU 2… 순서대로 넘겨받습니다', 'GPU 1 runs the first layers, GPU 2 the next… in order')}</Txt>
      <Txt x={160} y={148} anchor="middle" size={9} fill={C.dim}>{L('한 GPU에 안 들어가는 모델을 올릴 수 있지만 한 번에 하나만 일합니다', 'Fits big models, but only one GPU works at a time')}</Txt>
    </Svg>
  );
}

export function DCP({ t }: P) {
  const hi = Math.floor(t / 0.8) % 4;
  return (
    <Svg label={L('긴 문맥의 KV 캐시를 순서대로 잘라 GPU에 나눠 두는 방식', 'Splitting a long context\'s KV cache across GPUs')}>
      <Txt x={10} y={16} size={9}>{L('한 요청의 긴 문맥 (토큰 16개)', 'One request\'s long context (16 tokens)')}</Txt>
      {Array.from({ length: 16 }, (_, i) => (
        <rect key={i} x={12 + i * 18.6} y={22} width={16} height={14} rx={2.5} fill={TOK[Math.floor(i / 4)]} opacity={Math.floor(i / 4) === hi ? 1 : 0.6} />
      ))}
      {[0, 1, 2, 3].map((g) => (
        <g key={g}>
          <Line x1={12 + (g * 4 + 2) * 18.6} y1={36} x2={GX(g) + 32} y2={58} stroke={TOK[g]} op={0.7} />
          <Gpu x={GX(g)} y={58} w={64} h={40} name={`GPU ${g + 1}`} lit={g === hi ? 1 : 0} color={TOK[g]} />
          {[0, 1, 2, 3].map((k) => (
            <rect key={k} x={GX(g) + 7 + k * 13} y={70} width={11} height={16} rx={2} fill={TOK[g]} opacity={0.85} />
          ))}
        </g>
      ))}
      <Txt x={160} y={132} anchor="middle" size={9}>{L('GPU마다 문맥의 일부 구간만 저장합니다', 'Each GPU stores only part of the context')}</Txt>
      <Txt x={160} y={147} anchor="middle" size={9} fill={C.dim}>{L('TP만 쓰면 같은 캐시가 GPU마다 복제되는데, 그 낭비를 없앱니다', 'Avoids TP\'s duplicate cache copy on every GPU')}</Txt>
      <Txt x={160} y={162} anchor="middle" size={9} fill={C.dim}>{L('대신 구간별 결과를 모으는 통신이 늘어납니다', 'But combining per-chunk results adds communication')}</Txt>
    </Svg>
  );
}

export function Comm({ t }: P) {
  const ph = (t / 2.2) % 1;
  const sq = (cx: number, cy: number) => [
    [cx - 34, cy - 30],
    [cx + 34, cy - 30],
    [cx + 34, cy + 30],
    [cx - 34, cy + 30],
  ];
  const A = sq(82, 70);
  const B = sq(238, 70);
  return (
    <Svg label={L('GPU 사이 통신 방식 두 가지', 'Two ways GPUs communicate')}>
      <Txt x={82} y={16} anchor="middle" fill={C.ink} bold>All-reduce</Txt>
      <Txt x={238} y={16} anchor="middle" fill={C.ink} bold>All-to-all</Txt>
      {A.map(([x, y], i) => {
        const go = ph < 0.5 ? ease(ph * 2) : 1 - ease(ph * 2 - 1);
        return (
          <g key={i}>
            <Line x1={x} y1={y} x2={82} y2={70} />
            <circle cx={lerp(x, 82, go)} cy={lerp(y, 70, go)} r={3.5} fill={ph < 0.5 ? TOK[i] : C.lamp} />
            <rect x={x - 11} y={y - 9} width={22} height={18} rx={4} fill="#0d1220" stroke={TOK[i]} />
          </g>
        );
      })}
      <circle cx={82} cy={70} r={10} fill="#0d1220" stroke={C.lamp} />
      <Txt x={82} y={74} anchor="middle" size={10} fill={C.lamp} bold>Σ</Txt>
      {B.flatMap(([x, y], i) =>
        B.map(([x2, y2], j) =>
          i === j ? null : (
            <g key={`${i}-${j}`}>
              {i < j && <Line x1={x} y1={y} x2={x2} y2={y2} op={0.6} />}
              <circle cx={lerp(x, x2, ease(ph))} cy={lerp(y, y2, ease(ph))} r={2.8} fill={TOK[i]} />
            </g>
          ),
        ),
      )}
      {B.map(([x, y], i) => (
        <rect key={i} x={x - 11} y={y - 9} width={22} height={18} rx={4} fill="#0d1220" stroke={TOK[i]} />
      ))}
      <Txt x={82} y={128} anchor="middle" size={9}>{L('모두의 값을 합쳐', 'Sum everyone\'s values;')}</Txt>
      <Txt x={82} y={141} anchor="middle" size={9}>{L('같은 결과를 나눠 받음', 'all get the same result')}</Txt>
      <Txt x={82} y={157} anchor="middle" size={9} fill={C.dim}>{L('TP에서 층마다 필요', 'Needed every layer in TP')}</Txt>
      <Txt x={238} y={128} anchor="middle" size={9}>{L('서로에게 각기 다른', 'Send different data')}</Txt>
      <Txt x={238} y={141} anchor="middle" size={9}>{L('데이터를 보냄', 'to each GPU')}</Txt>
      <Txt x={238} y={157} anchor="middle" size={9} fill={C.dim}>{L('EP에서 토큰을 주고받을 때', 'Used to exchange tokens in EP')}</Txt>
    </Svg>
  );
}

/* ───────── 서빙 방식 ───────── */

export function Chunked({ t }: P) {
  const ph = (t / 5) % 1;
  const cur = lerp(64, 306, ph);
  const dec = (x: number, y: number, k: number) => <rect key={k} x={x} y={y} width={9} height={18} rx={2} fill={C.out} opacity={x <= cur ? 0.95 : 0.25} />;
  return (
    <Svg label={L('긴 프리필을 잘라 디코드 사이에 끼워 넣는 방식', 'Splitting a long prefill and interleaving it with decode')}>
      <Txt x={10} y={16} fill={C.ink} bold>{L('통째로 넣으면', 'All at once')}</Txt>
      <rect x={64} y={24} width={150} height={18} rx={3} fill={C.attn} opacity={0.85} />
      <Txt x={139} y={37} anchor="middle" size={9} fill="#0b1020" bold>{L('긴 프롬프트 프리필', 'Long prompt prefill')}</Txt>
      {[0, 1, 2, 3, 4, 5].map((k) => dec(220 + k * 14, 24, k))}
      <Txt x={10} y={58} size={9} fill={C.bad}>{L('다른 사람의 답(초록)이 그동안 멈춤', 'Others\' answers (green) stall meanwhile')}</Txt>
      <Txt x={10} y={88} fill={C.ink} bold>{L('잘라서 넣으면 (chunked prefill)', 'In chunks (chunked prefill)')}</Txt>
      {[0, 1, 2, 3, 4].map((k) => (
        <g key={k}>
          <rect x={64 + k * 46} y={96} width={28} height={18} rx={3} fill={C.attn} opacity={0.85} />
          {dec(64 + k * 46 + 31, 96, k)}
        </g>
      ))}
      <Line x1={cur} y1={20} x2={cur} y2={118} stroke={C.lamp} dash />
      <Txt x={10} y={132} size={9} fill={C.out}>{L('답이 끊기지 않고 계속 나옴', 'Answers keep streaming without pauses')}</Txt>
      <Txt x={10} y={156} size={9} fill={C.dim}>{L('긴 요청 하나가 줄 전체를 막는 일을 줄입니다', 'Less chance one long request blocks the whole queue')}</Txt>
    </Svg>
  );
}

export function Paged({ t }: P) {
  const grow = Math.floor(t / 0.5) % 30;
  const cols = 14;
  const cells: ReactNode[] = [];
  for (let i = 0; i < cols * 4; i++) {
    const owner = Math.floor(rnd(i * 17 + 2) * 3);
    const order = Math.floor(rnd(i * 5 + 9) * 30);
    const used = order < grow;
    cells.push(
      <rect key={i} x={14 + (i % cols) * 21} y={28 + Math.floor(i / cols) * 19} width={18} height={15} rx={3} fill={used ? TOK[owner] : 'none'} stroke={used ? 'none' : C.line} opacity={used ? 0.85 : 1} />,
    );
  }
  return (
    <Svg label={L('KV 캐시를 같은 크기의 블록으로 나눠 빈 곳에 채우는 방식', 'KV cache split into equal blocks placed in free slots')}>
      <Txt x={14} y={18} size={9}>{L('GPU 메모리 (칸 하나 = 토큰 몇 개분의 KV 블록)', 'GPU memory (1 cell = KV block for a few tokens)')}</Txt>
      {cells}
      {[0, 1, 2].map((k) => (
        <g key={k}>
          <rect x={14 + k * 62} y={112} width={9} height={9} rx={2} fill={TOK[k]} />
          <Txt x={27 + k * 62} y={120} size={9}>{L(`요청 ${k + 1}`, `Request ${k + 1}`)}</Txt>
        </g>
      ))}
      <Txt x={14} y={142} size={9}>{L('요청이 길어지면 비어 있는 블록 아무 데나 하나씩 더 받습니다', 'Growing requests grab any free block, one at a time')}</Txt>
      <Txt x={14} y={158} size={9} fill={C.dim}>{L('미리 큰 자리를 잡아 둘 필요가 없어 메모리 낭비가 줄어듭니다', 'No need to reserve big space upfront, so less waste')}</Txt>
    </Svg>
  );
}

export function Offload({ t }: P) {
  const ph = (t / 6) % 1;
  // 한 세션의 캐시가 GPU → CPU → SSD 로 내려갔다가 다시 올라온다
  const level = ph < 0.2 ? 0 : ph < 0.4 ? 1 : ph < 0.6 ? 2 : ph < 0.8 ? 1 : 0;
  const tiers = [
    { name: L('GPU 메모리', 'GPU HBM'), note: L('빠름 · 좁음', 'fast · small'), w: 190, c: C.attn },
    { name: L('CPU 메모리', 'CPU RAM'), note: L('보통', 'medium'), w: 235, c: C.ff },
    { name: 'SSD', note: L('느림 · 넓음', 'slow · large'), w: 290, c: C.proj },
  ];
  return (
    <Svg label={L('안 쓰는 KV 캐시를 더 느리고 넓은 저장소로 옮기는 방식', 'Moving idle KV cache to slower, larger storage')}>
      {tiers.map((tr, i) => (
        <g key={tr.name}>
          <Rect x={14} y={14 + i * 38} w={tr.w} h={30} stroke={tr.c} r={6} />
          <Txt x={22} y={33 + i * 38} size={9} fill={tr.c} bold>{tr.name}</Txt>
          <Txt x={14 + tr.w - 8} y={33 + i * 38} anchor="end" size={8} fill={C.dim}>{tr.note}</Txt>
          {i === 0 && [0, 1].map((k) => <rect key={k} x={88 + k * 20} y={21} width={16} height={16} rx={3} fill={TOK[k + 1]} opacity={0.8} />)}
        </g>
      ))}
      <rect x={level === 0 ? 128 : 120 + level * 40} y={21 + level * 38} width={16} height={16} rx={3} fill={C.lamp} />
      <Txt x={14} y={142} size={9}>
        {ph < 0.2 ? L('대화 중: GPU에 둠', 'In conversation: keep on GPU') : ph < 0.6 ? L('한동안 조용함: 아래 단계로 내림', 'Idle for a while: move down a tier') : L('대화가 이어짐: 다시 올림', 'Conversation resumes: move back up')}
      </Txt>
      <Txt x={14} y={158} size={9} fill={C.dim}>{L('다시 계산하는 것보다 꺼내 오는 편이 빠를 때 이득입니다', 'Worth it when fetching beats recomputing')}</Txt>
    </Svg>
  );
}

export function Routing({ t }: P) {
  const step = Math.floor(t / 2.2);
  const ph = (t / 2.2) % 1;
  const want = step % 3;
  return (
    <Svg label={L('요청을 그 대화의 캐시를 가진 작업자에게 보내는 라우팅', 'Routing requests to the worker holding their cache')}>
      <circle cx={lerp(16, 58, ease(ph * 3))} cy={72} r={6} fill={TOK[want]} />
      <Rect x={66} y={52} w={60} h={40} fill={C.soft} stroke={C.line} r={8} />
      <Txt x={96} y={76} anchor="middle" fill={C.ink}>{L('라우터', 'Router')}</Txt>
      {[0, 1, 2].map((w) => {
        const y = 18 + w * 42;
        const on = w === want;
        return (
          <g key={w}>
            <Line x1={126} y1={72} x2={206} y2={y + 15} stroke={on ? C.lamp : C.line} op={on ? 1 : 0.4} />
            <Rect x={206} y={y} w={100} h={30} fill={C.soft} stroke={on ? C.lamp : C.line} r={6} />
            <Txt x={214} y={y + 19} size={9}>{L(`작업자 ${w + 1}`, `Worker ${w + 1}`)}</Txt>
            <rect x={266} y={y + 7} width={30} height={16} rx={3} fill={TOK[w]} opacity={0.85} />
            <Txt x={281} y={y + 19} anchor="middle" size={8} fill="#0b1020" bold>{L('캐시', 'Cache')}</Txt>
            {on && <circle cx={lerp(126, 206, ease(ph * 2 - 0.5))} cy={lerp(72, y + 15, ease(ph * 2 - 0.5))} r={4} fill={TOK[want]} opacity={ph > 0.3 ? 1 : 0} />}
          </g>
        );
      })}
      <Txt x={10} y={150} size={9}>{L('같은 색 캐시를 이미 가진 작업자에게 보냅니다', 'Sent to the worker that holds the matching cache')}</Txt>
      <Txt x={10} y={164} size={9} fill={C.dim}>{L('아무 데나 보내면 캐시가 없어 처음부터 다시 읽어야 합니다', 'Elsewhere, the whole prompt must be reprocessed')}</Txt>
    </Svg>
  );
}

/* ───────── 성능 지표 ───────── */

export function IslOsl({ t }: P) {
  const hi = Math.floor(t / 2.4) % 2;
  const rows = [
    { name: '1k-1k', isl: 1000, osl: 1000, note: L('주고받는 대화', 'Back-and-forth chat') },
    { name: '8k-1k', isl: 8000, osl: 1000, note: L('긴 문서를 읽고 짧게 답함', 'Read a long doc, answer briefly') },
  ];
  return (
    <Svg label={L('입력 길이와 출력 길이로 나타내는 작업 유형', 'Workload types described by input and output length')}>
      {rows.map((r, i) => {
        const y = 22 + i * 60;
        const a = (r.isl / 9000) * 240;
        const b = (r.osl / 9000) * 240;
        return (
          <g key={r.name} opacity={i === hi ? 1 : 0.55}>
            <Txt x={10} y={y} fill={C.ink} bold mono>{r.name}</Txt>
            <Txt x={62} y={y} size={9}>{r.note}</Txt>
            <Rect x={10} y={y + 8} w={a} h={20} fill={C.attn} op={0.85} />
            <Rect x={12 + a} y={y + 8} w={b} h={20} fill={C.out} op={0.85} />
            <Txt x={10} y={y + 41} size={9} fill={C.attn} bold mono>ISL {r.isl.toLocaleString('en-US')}</Txt>
            <Txt x={84} y={y + 41} size={9} fill={C.out} bold mono>OSL {r.osl.toLocaleString('en-US')}</Txt>
          </g>
        );
      })}
      <Txt x={10} y={146} size={9}>{L('ISL은 입력 토큰 수, OSL은 출력 토큰 수입니다', 'ISL = input tokens, OSL = output tokens')}</Txt>
      <Txt x={10} y={160} size={9} fill={C.dim}>{L('이 비율이 다르면 같은 장비라도 성능 숫자가 크게 달라집니다', 'Same hardware, different ratio: very different numbers')}</Txt>
    </Svg>
  );
}

export function Goodput({ t }: P) {
  const n = 16;
  const shown = 1 + (Math.floor(t / 0.35) % (n + 4));
  let ok = 0;
  const dots: ReactNode[] = [];
  for (let i = 0; i < Math.min(n, shown); i++) {
    const lat = 0.15 + rnd(i * 3.7 + 1) * 0.85;
    const good = lat < 0.62;
    if (good) ok++;
    dots.push(<circle key={i} cx={30 + i * 17.5} cy={112 - lat * 90} r={5} fill={good ? C.out : C.bad} />);
  }
  const done = Math.min(n, shown);
  return (
    <Svg label={L('기준 시간 안에 끝난 요청만 세는 지표', 'Metric counting only requests finished within the target time')}>
      <Line x1={20} y1={112} x2={308} y2={112} />
      <Line x1={20} y1={20} x2={20} y2={112} />
      <Line x1={20} y1={112 - 0.62 * 90} x2={308} y2={112 - 0.62 * 90} stroke={C.lamp} dash />
      <Txt x={306} y={112 - 0.62 * 90 - 5} anchor="end" size={9} fill={C.lamp}>{L('약속한 응답 시간 (SLO)', 'Target latency (SLO)')}</Txt>
      <Txt x={24} y={28} size={8} fill={C.dim}>{L('느림', 'Slow')}</Txt>
      {dots}
      <Txt x={20} y={132} size={9} mono>{L(`처리한 요청 ${done}개 · 기준 안에 든 요청 ${ok}개`, `Served ${done} req · ${ok} met SLO`)}</Txt>
      <Txt x={20} y={148} size={9}>{L('굿풋은 기준을 지킨 요청만 센 처리량입니다', 'Goodput = throughput of requests that met the SLO')}</Txt>
      <Txt x={20} y={162} size={9} fill={C.dim}>{L('많이 처리해도 늦게 나온 답은 세지 않습니다', 'Late answers don\'t count, however many you serve')}</Txt>
    </Svg>
  );
}

export function Pareto({ t }: P) {
  const pts = Array.from({ length: 18 }, (_, i) => {
    const a = rnd(i * 2.3 + 1);
    const b = rnd(i * 5.1 + 7);
    const x = 0.08 + a * 0.86;
    const y = Math.min(0.95, (1 - x) * (0.55 + b * 0.5) + 0.04);
    return { x, y };
  });
  const front = pts.filter((p) => !pts.some((q) => q !== p && q.x >= p.x && q.y >= p.y)).sort((p, q) => p.x - q.x);
  const hi = front[Math.floor(t / 1.2) % front.length];
  const X = (v: number) => 34 + v * 270;
  const Y = (v: number) => 116 - v * 98;
  return (
    <Svg label={L('여러 설정 중 더 나은 것이 없는 설정들을 이은 곡선', 'Curve linking configs that no other config beats')}>
      <Line x1={34} y1={116} x2={308} y2={116} />
      <Line x1={34} y1={14} x2={34} y2={116} />
      {pts.map((p, i) => (
        <circle key={i} cx={X(p.x)} cy={Y(p.y)} r={3.5} fill={front.includes(p) ? C.lamp : C.dim} opacity={front.includes(p) ? 1 : 0.6} />
      ))}
      <polyline points={front.map((p) => `${X(p.x)},${Y(p.y)}`).join(' ')} fill="none" stroke={C.lamp} strokeWidth={1.4} />
      <circle cx={X(hi.x)} cy={Y(hi.y)} r={7} fill="none" stroke={C.ink} strokeWidth={1.4} />
      <Txt x={171} y={132} anchor="middle" size={9}>{L('전체 처리량 →', 'Total throughput →')}</Txt>
      <Txt x={40} y={22} size={9}>{L('↑ 한 사람이 느끼는 속도', '↑ Per-user speed')}</Txt>
      <Txt x={34} y={150} size={9}>{L('점 하나가 설정 하나. 금색 점은 둘 다 더 나은 설정이 없는 것들', 'Each dot is a config; gold = none better on both axes')}</Txt>
      <Txt x={34} y={164} size={9} fill={C.dim}>{L('이 선 위에서 용도에 맞는 점을 고릅니다', 'Pick the point on this curve that fits your use')}</Txt>
    </Svg>
  );
}

/* ───────── 생성 설정 ───────── */

export function Constrained({ t }: P) {
  const on = Math.floor(t / 2.6) % 2 === 1;
  const cands: [string, number, boolean][] = [
    ['{', 0.31, true],
    ['Sure', 0.27, false],
    ['The', 0.18, false],
    ['[', 0.14, true],
    ['Here', 0.1, false],
  ];
  const validSum = cands.filter((c) => c[2]).reduce((s, c) => s + c[1], 0);
  return (
    <Svg label={L('정해진 형식에 맞지 않는 토큰을 후보에서 빼는 방식', 'Removing tokens that break the required format')}>
      <Txt x={10} y={16} fill={C.lamp} bold>{on ? L('JSON 형식만 허용', 'Only JSON allowed') : L('제약 없음', 'No constraint')}</Txt>
      {cands.map(([label, p, valid], i) => {
        const q = on ? (valid ? p / validSum : 0) : p;
        return (
          <g key={label} opacity={on && !valid ? 0.35 : 1}>
            <Txt x={56} y={40 + i * 22} anchor="end" mono fill={C.ink}>{label}</Txt>
            <Rect x={64} y={30 + i * 22} w={200} h={13} fill={C.soft} />
            <Rect x={64} y={30 + i * 22} w={200 * q} h={13} fill={valid ? C.out : C.mid} />
            <Txt x={308} y={40 + i * 22} anchor="end" size={9} mono fill={on && !valid ? C.bad : C.mid}>
              {on && !valid ? L('막음', 'blocked') : `${Math.round(q * 100)}%`}
            </Txt>
          </g>
        );
      })}
      <Txt x={10} y={150} size={9}>{L('형식에 맞는 토큰만 남기고 나머지 확률을 0으로 만듭니다', 'Keep only tokens that fit the format; zero out the rest')}</Txt>
      <Txt x={10} y={164} size={9} fill={C.dim}>{L('그래서 결과가 항상 정해진 형식(JSON 등)으로 나옵니다', 'So output always follows the format (e.g. JSON)')}</Txt>
    </Svg>
  );
}
