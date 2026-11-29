import * as THREE from 'three';
import type { ExampleSpec } from '../spec/schema';
import { hasType, walk, type TNode } from '../layout/layout';
import type { ModelView } from './ModelView';

/**
 * 예시 입력이 왼쪽에서 오른쪽으로 층을 지나 결과가 나오는 과정을 그린다.
 *   문장 → (토크나이저) 토큰과 번호 → (임베딩) 숫자 벡터 → 층마다 값이 바뀜 → 점수 → 확률
 * 실제 추론은 하지 않는다. 벡터의 숫자는 화면용으로 만든 값이고,
 * 화면의 모든 것은 시간 t의 순수 함수라서 재생 막대를 어디로 옮겨도 같은 장면이 나온다.
 */
export interface FlowState {
  pass: number;
  /** 지금 도착했거나 향하고 있는 단계 (-1: 아직 입력 전) */
  stage: number;
  phase: 'travel' | 'reveal' | 'done';
  /** 지금까지 공개된 출력 단계 수 */
  revealed: number;
  /** 값 표시를 새로 그리기 위한 눈금 */
  tick: number;
  /** 시간 순환 구간에서 지금 읽는 토큰의 순번 (아니면 -1) */
  reading: number;
}

/** 지금 이 순간 값이 어떤 모습인지 (패널 표시용) */
export type FlowValue =
  | { kind: 'text'; text: string }
  | { kind: 'ids'; tokens: string[]; ids: number[]; /** 스펙에 번호가 없어 화면용으로 만든 번호인가 */ made: boolean }
  | { kind: 'vector'; token: string; values: number[]; count: number }
  | { kind: 'logits'; rows: [string, number][] }
  | { kind: 'probs' };

export const UNIT_COLORS = ['#7fd4ff', '#8ef0c9', '#ffd37a', '#ff9f8a', '#c9a6ff', '#9fe0ff', '#f6a6d6', '#b9f08a'];
export const PICK_COLOR = '#fff2c4';
/** 벡터 한 줄에 그리는 칸 수 (실제 차원 중 일부만 보여준다는 뜻) */
export const SHOWN_DIMS = 8;

const MAX_UNITS = 18;
const MAX_ARCS = 44;
const ARC_SEG = 14;
const K = SHOWN_DIMS;
const VECTOR_MAKERS = ['embedding', 'patchify', 'conv', 'linear', 'flatten'];

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

const NEG = new THREE.Color('#3f7cff');
const POS = new THREE.Color('#ffb04a');
const ZERO = new THREE.Color('#1a2132');

/** 값(-1..1)을 색으로: 음수는 파랑, 양수는 주황, 0 근처는 어둡게 */
export function valueColor(v: number, out = new THREE.Color()): THREE.Color {
  const a = Math.min(1, Math.abs(v));
  return out.copy(ZERO).lerp(v < 0 ? NEG : POS, Math.pow(a, 0.7));
}

interface Stream {
  tokens: string[];
  ids: number[];
  /** 처음부터 있는 줄기 수 */
  n0: number;
  /** 고른 토큰이 이 줄기에 붙는가 */
  grow: boolean;
  /** 번호가 스펙에 없어 화면용으로 만든 것인가 */
  made: boolean;
}

interface Pass {
  start: number;
  /** 문장이 나타나 머무는 시간 (첫 통과에만 있음) */
  lead: number;
  /** 단계별 소요 시간과 시작 시각 (lead가 끝난 시점 기준) */
  durs: number[];
  cum: number[];
  /** lead + 모든 단계 */
  travel: number;
  reveal: number;
}

export class Flow {
  readonly total: number;
  private passes: Pass[] = [];
  private stages: TNode[];
  private attn: boolean[];
  private causal: boolean[];
  private group = new THREE.Group();
  private beads: THREE.InstancedMesh;
  private trails: THREE.InstancedMesh;
  private cells: THREE.InstancedMesh;
  private arcs: THREE.LineSegments;
  private arcPos: Float32Array;
  private arcCol: Float32Array;
  private generate: boolean;
  /**
   * 구간: 같은 갈래에 속한 연속된 단계들. 구간마다 지나가는 줄기와,
   * 토큰으로 갈라지는 단계·벡터가 되는 단계가 따로 있다.
   */
  private segStart: number[] = [];
  /** 그 구간의 토크나이저 단계 (없으면 -1) */
  private tokAt: number[] = [];
  /** 그 구간에서 벡터가 처음 만들어지는 단계 */
  private vecAt: number[] = [];
  /** 시간 순환(recurrent loop) 안의 단계라면 몇 번째 도는 중인지, 아니면 -1 */
  private recur: number[] = [];
  private iLogit: number;
  private iProb: number;
  /** 갈래 id → 그 갈래를 지나는 줄기 ('' 는 갈래 밖) */
  private streams = new Map<string, Stream>();
  /** vals[단계][토큰 * K + 칸] */
  private vals: Float32Array[] = [];
  private card: HTMLElement;
  private outChip: HTMLElement;
  private tokEls: HTMLElement[] = [];

  constructor(
    private view: ModelView,
    private example: ExampleSpec,
    private layer: HTMLElement,
  ) {
    this.stages = view.stages;
    const S = this.stages.length;
    this.attn = this.stages.map((s) => hasType(s, 'attention'));
    this.causal = this.stages.map((s) => {
      let c = false;
      walk(s, (n) => {
        if (n.type === 'attention' && n.spec.mask === 'causal') c = true;
      });
      return c;
    });
    this.generate = example.output.kind === 'generate';
    for (let a = 0; a < S; ) {
      let b = a;
      while (b + 1 < S && this.stages[b + 1].lane === this.stages[a].lane) b++;
      let tok = -1;
      let vec = -1;
      for (let i = a; i <= b; i++) {
        if (tok < 0 && this.stages[i].type === 'tokenizer') tok = i;
        if (vec < 0 && VECTOR_MAKERS.some((t) => hasType(this.stages[i], t))) vec = i;
      }
      // 벡터를 만드는 단계가 없는 구간: 첫 구간이면 첫 단계에서, 뒤 구간이면 들어올 때 이미 벡터다
      if (vec < 0) vec = a === 0 ? 0 : a - 1;
      for (let i = a; i <= b; i++) {
        this.segStart.push(a);
        this.tokAt.push(tok);
        this.vecAt.push(vec);
      }
      a = b + 1;
    }
    // 시간 순환: 같은 층을 토큰마다 한 번씩 돈다. 몇 번째 도는 중인지 센다
    const seenCount = new Map<TNode, number>();
    for (const st of this.stages) {
      let inRecurrent = false;
      for (let a: TNode | null = st.parent; a; a = a.parent) if (a.role === 'loop' && a.spec.recurrent) inRecurrent = true;
      const q = seenCount.get(st) ?? 0;
      seenCount.set(st, q + 1);
      this.recur.push(inRecurrent ? q : -1);
    }
    this.iLogit = this.stages.map((s) => s.type).lastIndexOf('unembed');
    if (this.iLogit < 0 && this.stages[S - 1]?.type === 'softmax') this.iLogit = S - 2;
    this.iProb = this.stages.map((s) => s.type).lastIndexOf('softmax');

    const steps = example.output.steps;
    const fake = (tok: string) => 100 + (hashStr(tok) % 49000);
    const mkStream = (units: string[], ids: number[] | undefined, grow: boolean): Stream => {
      const tokens = [...units, ...(grow ? steps.map((st) => st.pick) : [])];
      return {
        tokens,
        ids: tokens.map((tok, i) => (i < units.length ? (ids?.[i] ?? fake(tok)) : (steps[i - units.length].id ?? fake(tok)))),
        n0: units.length,
        grow,
        made: !ids,
      };
    };
    const extra = example.streams ?? {};
    const someoneGrows = Object.values(extra).some((x) => x.grow);
    this.streams.set('', mkStream(example.input.units, example.input.ids, this.generate && !someoneGrows));
    for (const [lane, x] of Object.entries(extra)) this.streams.set(lane, mkStream(x.units, x.ids, this.generate && !!x.grow));
    this.makeValues();

    let t = 0;
    steps.forEach((_, k) => {
      const base = k === 0 ? Math.min(0.75, 16 / S) : Math.min(0.16, 3.4 / S);
      // 첫 통과에서는 문장이 들어가 토큰과 번호로 바뀌는 앞부분을 천천히 보여준다
      const durs = this.stages.map((_, i) => {
        if (k > 0) return i > 0 && this.segStart[i] === i ? Math.max(base, 0.5) : base;
        if (i === this.tokAt[i]) return Math.max(base, 3);
        if (this.segStart[i] === 0 && i <= this.vecAt[i]) return Math.max(base, 2);
        // 다른 갈래로 넘어갈 때는 줄기가 바뀌는 것이 보이도록 잠깐 머문다
        if (i > 0 && this.segStart[i] === i) return Math.max(base, 1.6);
        return base;
      });
      const cum: number[] = [];
      let acc = 0;
      for (const d of durs) {
        cum.push(acc);
        acc += d;
      }
      const lead = k === 0 ? 3 : 0;
      const p: Pass = { start: t, lead, durs, cum, travel: lead + acc, reveal: k === 0 ? 2.2 : 1.1 };
      this.passes.push(p);
      t += p.travel + p.reveal;
    });
    this.total = t;

    const glow = () =>
      new THREE.MeshBasicMaterial({
        toneMapped: false,
        transparent: true,
        depthTest: false,
        blending: THREE.AdditiveBlending,
      });
    this.beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 16, 12), glow(), MAX_UNITS);
    this.beads.renderOrder = 22;
    this.trails = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.03, 0.03), glow(), MAX_UNITS);
    this.trails.renderOrder = 19;
    this.cells = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 0.05),
      new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, depthTest: false }),
      MAX_UNITS * K,
    );
    this.cells.renderOrder = 20;
    for (const m of [this.beads, this.trails, this.cells]) m.frustumCulled = false;

    this.arcPos = new Float32Array(MAX_ARCS * ARC_SEG * 2 * 3);
    this.arcCol = new Float32Array(MAX_ARCS * ARC_SEG * 2 * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.arcPos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.arcCol, 3));
    this.arcs = new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({
        vertexColors: true,
        toneMapped: false,
        transparent: true,
        depthTest: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.arcs.renderOrder = 21;
    this.arcs.frustumCulled = false;

    this.group.add(this.trails, this.cells, this.beads, this.arcs);
    this.group.visible = false;
    view.flowGroup.add(this.group);

    // 3D 위에 겹쳐 보여주는 글자: 입력 문장, 토큰별 이름표, 결과
    const mk = (cls: string) => {
      const el = document.createElement('div');
      el.className = cls;
      el.hidden = true;
      layer.appendChild(el);
      return el;
    };
    this.card = mk('fl-card');
    this.outChip = mk('fl-out');
    for (let i = 0; i < MAX_UNITS; i++) this.tokEls.push(mk('fl-tok'));
  }

  /** 층을 지날 때마다 조금씩 달라지는 화면용 값을 미리 만든다 */
  private makeValues() {
    const S = this.stages.length;
    const N = MAX_UNITS * K;
    let prev = new Float32Array(N);
    const fresh = (seed: number) => {
      const out = new Float32Array(N);
      for (let j = 0; j < MAX_UNITS; j++) {
        const r = rng(hashStr(`seg${seed}-row${j}`) + j * 977);
        r();
        for (let c = 0; c < K; c++) out[j * K + c] = (r() + r() - 1) * 0.9;
      }
      return out;
    };
    for (let s = 0; s < S; s++) {
      if (this.segStart[s] === s) prev = fresh(s);
      if (s <= this.vecAt[s]) {
        this.vals.push(prev);
        continue;
      }
      const type = this.stages[s].type;
      const next = new Float32Array(N);
      const r = rng(hashStr(`stage-${s}`));
      r();
      r();
      for (let j = 0; j < MAX_UNITS; j++) {
        let norm = 0;
        for (let c = 0; c < K; c++) {
          const i = j * K + c;
          const noise = r() + r() - 1;
          let v: number;
          if (type === 'activation') v = prev[i] > 0 ? prev[i] : prev[i] * 0.08;
          else if (type === 'norm') v = prev[i];
          else if (type === 'add' || type === 'dropout' || type === 'positional') v = prev[i] + noise * 0.22;
          else v = prev[i] * 0.62 + noise * 0.62;
          next[i] = v;
          norm += v * v;
        }
        // 정규화: 한 토큰의 값 크기를 고르게 맞춘다
        const scale = type === 'norm' ? 0.62 / Math.sqrt(norm / K + 1e-6) : 1;
        for (let c = 0; c < K; c++) next[j * K + c] = Math.max(-1, Math.min(1, next[j * K + c] * scale));
      }
      this.vals.push(next);
      prev = next;
    }
  }

  dispose() {
    this.view.flowGroup.remove(this.group);
    for (const m of [this.beads, this.trails, this.cells]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.arcs.geometry.dispose();
    (this.arcs.material as THREE.Material).dispose();
    this.card.remove();
    this.outChip.remove();
    this.tokEls.forEach((e) => e.remove());
    this.view.setStageGlow(null, 0);
  }

  hide() {
    this.group.visible = false;
    this.card.hidden = true;
    this.outChip.hidden = true;
    this.tokEls.forEach((e) => (e.hidden = true));
    this.view.setStageGlow(null, 0);
  }

  private locate(t: number) {
    const tt = Math.min(Math.max(t, 0), this.total);
    let k = this.passes.length - 1;
    for (let i = 0; i < this.passes.length; i++) {
      const p = this.passes[i];
      if (tt < p.start + p.travel + p.reveal) {
        k = i;
        break;
      }
    }
    const p = this.passes[k];
    const tau = tt - p.start;
    const S = this.stages.length;
    const travelling = tau < p.travel;
    /** 문장이 나타나는 구간의 진행도 (그 구간이 아니면 1) */
    const lead = p.lead > 0 ? Math.min(1, tau / p.lead) : 1;
    let i = S - 1;
    let frac = 1;
    if (travelling) {
      const tt2 = tau - p.lead;
      if (tt2 < 0) {
        i = 0;
        frac = 0;
      } else {
        i = 0;
        while (i < S - 1 && tt2 >= p.cum[i + 1]) i++;
        frac = Math.min(0.9999, (tt2 - p.cum[i]) / p.durs[i]);
      }
    }
    return { k, p, tau, i, frac, travelling, lead };
  }

  stateAt(t: number): FlowState {
    const { k, p, tau, i, frac, travelling } = this.locate(t);
    const S = this.stages.length;
    const tick = Math.floor(t * 12);
    if (t >= this.total) return { pass: k, stage: S - 1, phase: 'done', revealed: this.passes.length, tick, reading: -1 };
    if (travelling) {
      const stage = frac < 0.25 ? i - 1 : i;
      const q = stage >= 0 ? this.recur[stage] : -1;
      const st = this.streamAt(Math.max(0, stage));
      return { pass: k, stage, phase: 'travel', revealed: k, tick, reading: q < 0 ? -1 : q + (st.grow ? k : 0) };
    }
    const r = (tau - p.travel) / p.reveal;
    return { pass: k, stage: S - 1, phase: 'reveal', revealed: r > 0.35 ? k + 1 : k, tick, reading: -1 };
  }

  private readoutIndex(nAll: number): number {
    const r = this.example.output.readout ?? (this.generate ? 'last' : 'pooled');
    if (r === 'last') return nAll - 1;
    if (r === 'first' || r === 'pooled') return 0;
    return Math.min(nAll - 1, r);
  }

  /** 단계 i를 지나는 줄기 */
  private streamAt(i: number): Stream {
    const lane = this.stages[Math.max(0, Math.min(i, this.stages.length - 1))].lane;
    return this.streams.get(lane) ?? this.streams.get('')!;
  }

  /** 토큰으로 쪼개졌는가 / 벡터가 되었는가 (i는 단계, 끝난 뒤면 단계 수) */
  private reps(k: number, i: number, frac: number) {
    const q = Math.min(i, this.stages.length - 1);
    const tok = this.tokAt[q];
    const vec = this.vecAt[q];
    const st = this.segStart[q];
    // 한 줄기로 들어온 문장이 토큰 수만큼 갈라지는 정도
    let split: number;
    if (k > 0 || st > 0) split = 1;
    else if (tok >= 0) split = i > tok ? 1 : i === tok ? smooth((frac - 0.45) / 0.3) : 0;
    else split = i > st ? 1 : smooth(frac / 0.4);
    const tokenized = split > 0.5;
    const vecAmount = i > vec ? 1 : i === vec ? smooth((frac - 0.5) / 0.35) : 0;
    return { tokenized, vecAmount, split };
  }

  /** 값 한 칸: 층에 머무는 동안 이전 값에서 새 값으로 바뀐다 */
  private valueOf(j: number, c: number, i: number, frac: number): number {
    const lo = Math.max(0, this.vecAt[i], this.segStart[i]);
    const a = this.vals[Math.max(lo, i - 1)][j * K + c];
    const b = this.vals[Math.max(lo, i)][j * K + c];
    return a + (b - a) * smooth((frac - 0.45) / 0.5);
  }

  /** 지금 지나가는 줄기들: 갈래마다 다르다. revealed는 지금까지 고른 토큰 수 */
  unitsAt(t: number, revealed: number): { tokens: string[]; n0: number; lane: string } {
    const { i, frac } = this.locate(t);
    // 다른 갈래로 넘어가는 중에는 앞 절반 동안 이전 갈래를 보여준다
    const ie = i > 0 && this.segStart[i] === i && smooth(frac / 0.6) < 0.5 ? i - 1 : i;
    const st = this.streamAt(ie);
    return { tokens: st.tokens.slice(0, st.n0 + (st.grow ? revealed : 0)), n0: st.n0, lane: this.stages[ie].lane };
  }

  valueAt(t: number): FlowValue {
    const { k, i, frac, travelling } = this.locate(t);
    const stream = this.streamAt(i);
    const nAll = stream.n0 + (stream.grow ? k : 0);
    const { tokenized, vecAmount } = this.reps(k, i, frac);
    if (!travelling || (this.iProb >= 0 && (i > this.iProb || (i === this.iProb && frac > 0.6)))) return { kind: 'probs' };
    if (this.iLogit >= 0 && (i > this.iLogit || (i === this.iLogit && frac > 0.6))) {
      const step = this.example.output.steps[k];
      return { kind: 'logits', rows: step.candidates.slice(0, 5).map(([l, p]) => [l, Math.log(p) + 11] as [string, number]) };
    }
    if (!tokenized) return { kind: 'text', text: this.example.input.text ?? this.example.input.units.join('') };
    if (vecAmount < 0.5) {
      if (this.tokAt[i] < 0) return { kind: 'text', text: stream.tokens.slice(0, nAll).join(' · ') };
      return { kind: 'ids', tokens: stream.tokens.slice(0, nAll), ids: stream.ids.slice(0, nAll), made: stream.made };
    }
    const j = this.readoutIndex(nAll);
    const values: number[] = [];
    for (let c = 0; c < K; c++) values.push(this.valueOf(j, c, i, frac));
    return { kind: 'vector', token: stream.tokens[j], values, count: nAll };
  }

  /** t 시점의 장면을 그린다 */
  render(t: number) {
    this.group.visible = true;
    const { k, p, tau, i, frac, travelling, lead } = this.locate(t);
    const S = this.stages.length;
    const boxes = this.stages.map((s) => this.view.stageBox(s));
    let left = Infinity;
    let right = -Infinity;
    for (const b of boxes) {
      left = Math.min(left, b.u - b.len / 2);
      right = Math.max(right, b.u + b.len / 2);
    }
    const entryU = left - 2.6;
    const lastBox = boxes[S - 1];
    const outU = lastBox.u + lastBox.len / 2 + 1.9;
    const uAt = (s: number) => (s < 0 ? entryU : boxes[Math.min(s, S - 1)].u);
    const hAt = (s: number) => boxes[Math.max(0, Math.min(s, S - 1))].H;
    const dAt = (s: number) => boxes[Math.max(0, Math.min(s, S - 1))].D;
    const vAt = (s: number) => boxes[Math.max(0, Math.min(s, S - 1))].v;
    /** 갈래에 들어서는 자리 */
    const laneEntry = (s: number) => boxes[s].u - boxes[s].len / 2 - 1.1;

    // 위치: 단계 i-1 → i 로 이동한 뒤 잠깐 머문다
    let u: number;
    let H: number;
    let D: number;
    let dwell = 0;
    let rise = 0;
    /** 순환 구간에서 뒤로 돌아갈 때 아래로 내려가는 정도 */
    let dip = 0;
    /** 세로 중심 (갈래 안에서는 0이 아니다) */
    let cv: number;
    /** 지금 줄기가 속한 단계: 다른 갈래로 넘어가는 중에는 앞 절반이 이전 단계 */
    let ie = travelling ? i : S - 1;
    /** 갈래를 바꿀 때 사라졌다 나타나는 정도 */
    let swap = 1;
    if (travelling) {
      const m = smooth(frac / 0.6);
      const switching = i > 0 && this.segStart[i] === i;
      if (switching) {
        if (m < 0.5) {
          ie = i - 1;
          u = uAt(i - 1);
          swap = 1 - m * 2;
        } else {
          const w = (m - 0.5) * 2;
          u = laneEntry(i) + (uAt(i) - laneEntry(i)) * w;
          swap = w;
        }
        H = hAt(ie);
        D = dAt(ie);
        cv = vAt(ie);
      } else {
        u = uAt(i - 1) + (uAt(i) - uAt(i - 1)) * m;
        H = hAt(i - 1) + (hAt(i) - hAt(i - 1)) * m;
        D = dAt(i - 1) + (dAt(i) - dAt(i - 1)) * m;
        cv = i > 0 ? vAt(i - 1) + (vAt(i) - vAt(i - 1)) * m : vAt(0);
        if (i > 0 && uAt(i) < uAt(i - 1)) dip = Math.sin(Math.PI * m);
      }
      dwell = frac < 0.45 ? 0 : Math.sin(Math.PI * Math.min(1, (frac - 0.45) / 0.55));
    } else {
      u = uAt(S - 1);
      H = hAt(S - 1);
      D = dAt(S - 1);
      cv = vAt(S - 1);
      rise = smooth((tau - p.travel) / (p.reveal * 0.4));
    }
    const stream = this.streamAt(ie);
    const reading = travelling && this.recur[ie] >= 0 ? this.recur[ie] + (stream.grow ? k : 0) : -1;
    const seg = this.segStart[ie];
    const startU = seg === 0 ? entryU : laneEntry(seg);

    const isLast = k === this.passes.length - 1;
    const fadeIn = smooth(tau / 0.25);
    const fadeOut = isLast ? 1 : 1 - smooth((tau - (p.travel + p.reveal - 0.3)) / 0.3);
    const alpha = fadeIn * fadeOut * swap;

    const nAll = stream.n0 + (stream.grow ? k : 0);
    const first = Math.max(0, nAll - MAX_UNITS);
    const n = nAll - first;
    const spacing = n > 1 ? Math.min(0.72, (H - 1.3) / (n - 1)) : 0;
    const { tokenized, vecAmount, split } = this.reps(k, travelling ? ie : S, ie === i ? frac : 1);
    const rowY = (j: number) => cv + ((n - 1) / 2 - j) * spacing * split; // 첫 토큰이 맨 위
    const yOf = (j: number) => cv + (rowY(j) - cv) * (1 - dip) - dip * (H / 2 + 0.75);

    // 토큰마다 숫자 칸 한 줄: 판 앞면 바로 앞에서, 구슬 뒤에 가로로 늘어선다 (줄 × 칸 = 값의 행렬)
    const cw = 0.25;
    const cellH = n > 1 ? Math.min(0.42, spacing * 0.82) : 0.42;
    const zBead = D / 2 + 0.3;
    const stripLen = cw * K * vecAmount;

    const readout = this.example.output.readout ?? (this.generate ? 'last' : 'pooled');
    const isReadout = (j: number) => {
      const abs = j + first;
      if (readout === 'pooled') return true;
      if (readout === 'last') return abs === nAll - 1;
      if (readout === 'first') return abs === 0;
      return abs === readout;
    };

    const mtx = new THREE.Matrix4();
    const col = new THREE.Color();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const at: { x: number; y: number; ok: boolean; a: number; ro: boolean }[] = [];
    for (let j = 0; j < MAX_UNITS; j++) {
      if (j >= n) {
        this.beads.setMatrixAt(j, zero);
        this.trails.setMatrixAt(j, zero);
        for (let c = 0; c < K; c++) this.cells.setMatrixAt(j * K + c, zero);
        continue;
      }
      const abs = j + first;
      const ro = isReadout(j);
      let bu = u;
      let by = yOf(j);
      let a = alpha;
      // 시간 순환: 아직 읽지 않은 토큰은 감추고, 이미 읽은 토큰은 흐리게 둔다
      if (reading >= 0) a *= abs > reading ? 0 : abs < reading ? 0.3 : 1;
      if (rise > 0) {
        if (ro) {
          by = cv + (by - cv) * (1 - rise);
          bu = u + (outU - u) * rise;
        } else a *= 1 - 0.75 * rise;
      }
      const generated = abs >= stream.n0;
      col.set(generated ? PICK_COLOR : UNIT_COLORS[abs % UNIT_COLORS.length]);
      pos.set(bu, by, zBead);
      scl.setScalar((1 + 0.35 * dwell) * (ro && rise > 0 ? 1 + 0.5 * rise : 1));
      mtx.compose(pos, quat, scl);
      this.beads.setMatrixAt(j, mtx);
      this.beads.setColorAt(j, col.clone().multiplyScalar(2.2 * a));

      const len = Math.max(0.001, u - startU);
      pos.set(startU + len / 2, rowY(j), zBead);
      scl.set(len, 1, 1);
      mtx.compose(pos, quat, scl);
      this.trails.setMatrixAt(j, mtx);
      this.trails.setColorAt(j, col.clone().multiplyScalar(0.45 * a * (1 - dip)));

      for (let c = 0; c < K; c++) {
        const idx = j * K + c;
        // 칸은 색을 섞지 않고 덮어 그리므로, 보이지 않아야 할 줄은 아예 그리지 않는다
        if (vecAmount <= 0.01 || a < 0.05) {
          this.cells.setMatrixAt(idx, zero);
          continue;
        }
        const v = travelling ? this.valueOf(abs, c, ie, ie === i ? frac : 1) : this.vals[S - 1][abs * K + c];
        pos.set(bu - 0.2 - cw * (K - c - 0.5), by, zBead);
        scl.set(cw * 0.86, cellH * vecAmount, 1);
        mtx.compose(pos, quat, scl);
        this.cells.setMatrixAt(idx, mtx);
        this.cells.setColorAt(idx, valueColor(v, col).multiplyScalar((0.35 + 1.25 * Math.min(1, Math.abs(v) + 0.15)) * a));
      }
      const sp = this.view.project(bu - (stripLen > 0 ? 0.2 + stripLen : 0), by, zBead);
      at.push({ ...sp, a, ro });
    }
    for (const m of [this.beads, this.trails, this.cells]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }

    // 어텐션: 토큰 사이를 잇는 호
    this.arcCol.fill(0);
    if (travelling && this.attn[i] && dwell > 0 && n > 1) {
      const rand = rng((i + 1) * 7919 + n * 31 + k * 101);
      const c = new THREE.Color();
      let a = 0;
      for (let j = 0; j < n && a < MAX_ARCS; j++) {
        const links = Math.min(n - 1, 2);
        for (let l = 0; l < links && a < MAX_ARCS; l++) {
          const src = this.causal[i] ? (j === 0 ? -1 : Math.floor(rand() * j)) : (j + 1 + Math.floor(rand() * (n - 1))) % n;
          const weight = 0.25 + 0.75 * rand();
          if (src < 0 || src === j) continue;
          const y0 = yOf(src);
          const y1 = yOf(j);
          const lift = 0.34 + 0.12 * Math.abs(j - src);
          c.set(UNIT_COLORS[(j + first) % UNIT_COLORS.length]).multiplyScalar(1.5 * weight * dwell * alpha);
          for (let s = 0; s < ARC_SEG; s++) {
            const o = (a * ARC_SEG + s) * 6;
            for (let e = 0; e < 2; e++) {
              const w = (s + e) / ARC_SEG;
              const bulge = 4 * w * (1 - w);
              this.arcPos[o + e * 3] = u - lift * bulge;
              this.arcPos[o + e * 3 + 1] = y0 + (y1 - y0) * w;
              this.arcPos[o + e * 3 + 2] = zBead + 0.5 * bulge * (l ? 0.4 : 1);
              this.arcCol[o + e * 3] = c.r;
              this.arcCol[o + e * 3 + 1] = c.g;
              this.arcCol[o + e * 3 + 2] = c.b;
            }
          }
          a++;
        }
      }
      (this.arcs.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }
    (this.arcs.geometry.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;

    this.view.setStageGlow(travelling && i >= 0 ? this.stages[i].id : null, 0.25 + 0.75 * dwell);

    /* ── 겹쳐 보이는 글자 ── */
    // 입력 문장: 토큰으로 쪼개지기 전까지
    const showCard = !tokenized;
    this.card.hidden = !showCard;
    if (showCard) {
      // 왼쪽 패널에 가리지 않도록, 들어오는 줄기 바로 위에 띄운다
      const sp = this.view.project(u, cv + 0.5, zBead);
      const minX = window.innerWidth >= 760 ? 300 : 12;
      // 문장이 한 글자씩 찍힌 뒤 토크나이저로 들어간다
      const full = this.example.input.text ?? this.example.input.units.join('');
      const typed = lead >= 1 ? full : full.slice(0, Math.ceil(full.length * Math.min(1, lead / 0.6)));
      const text = lead < 0.62 ? `${typed}▍` : typed;
      if (this.card.textContent !== text) this.card.textContent = text;
      this.card.style.opacity = String(alpha);
      this.card.style.transform = `translate(${Math.round(Math.max(minX, sp.x - 90))}px, ${Math.round(sp.y)}px) translateY(-100%)`;
      if (!sp.ok) this.card.hidden = true;
    }
    // 줄마다 붙는 이름표: 토크나이저를 지나면 글자가 아니라 번호, 임베딩을 지나면 그 줄의 숫자를 보여준다
    const asVector = vecAmount >= 0.5;
    const num = (v: number) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2);
    const order = at.map((_, j) => j).sort((p1, p2) => Number(at[p2].ro) - Number(at[p1].ro));
    const placed: number[] = [];
    const visible = new Set<number>();
    if (tokenized && rise < 0.6)
      for (const j of order) {
        const sp = at[j];
        if (!sp.ok || sp.a < 0.05 || placed.some((y) => Math.abs(y - sp.y) < 15)) continue;
        placed.push(sp.y);
        visible.add(j);
      }
    this.tokEls.forEach((el, j) => {
      const on = visible.has(j);
      el.hidden = !on;
      if (!on) return;
      const abs = j + first;
      let text: string;
      if (asVector) {
        const v = (c: number) => (travelling ? this.valueOf(abs, c, ie, ie === i ? frac : 1) : this.vals[S - 1][abs * K + c]);
        text = `[${num(v(0))} ${num(v(1))} ${num(v(2))} …]`;
      } else if (this.tokAt[ie] >= 0) text = String(stream.ids[abs]);
      else text = stream.tokens[abs].replace(/^ /, '·');
      el.classList.toggle('fl-id', !asVector && this.tokAt[ie] >= 0);
      if (el.textContent !== text) el.textContent = text;
      el.style.borderColor = abs >= stream.n0 ? PICK_COLOR : UNIT_COLORS[abs % UNIT_COLORS.length];
      el.style.opacity = String(at[j].a * (1 - rise));
      el.style.transform = `translate(${Math.round(at[j].x - 12)}px, ${Math.round(at[j].y)}px) translate(-100%, -50%)`;
    });
    // 결과: 오른쪽 끝에서 튀어나온다
    const step = this.example.output.steps[k];
    const showOut = !travelling && rise > 0.5;
    this.outChip.hidden = !showOut;
    if (showOut) {
      const sp = this.view.project(outU, cv, zBead);
      const pct = step.candidates.find((c) => c[0] === step.pick)?.[1];
      this.outChip.textContent = step.pick.replace(/^ /, '·') + (pct ? `  ${Math.round(pct * 100)}%` : '');
      this.outChip.style.opacity = String(alpha * smooth((rise - 0.5) / 0.3));
      this.outChip.style.transform = `translate(${Math.round(sp.x + 14)}px, ${Math.round(sp.y)}px) translateY(-50%)`;
      if (!sp.ok) this.outChip.hidden = true;
    }
  }
}
