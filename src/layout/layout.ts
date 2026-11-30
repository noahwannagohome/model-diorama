import type { ModelSpec, NodeSpec } from '../spec/schema';
import { colorOf, ownParams, typeDef } from '../spec/registry';
import { L } from '../i18n';

/**
 * 스펙을 화면용 트리로 풀어낸 노드.
 * - leaf: 더 펼칠 것이 없는 레이어
 * - container: 펼치면 안쪽 구조가 보이는 노드 (블록, 어텐션 등)
 * - transparent: 자기 모양 없이 자식만 늘어놓는 구조 노드 (repeat, residual, 루트)
 */
export interface TNode {
  id: string;
  spec: NodeSpec;
  type: string;
  label: string;
  kind: 'leaf' | 'container' | 'transparent';
  role?: 'root' | 'repeat' | 'residual' | 'instance' | 'loop' | 'parallel' | 'lane';
  /** 속한 갈래의 id (갈래 밖이면 빈 문자열). 재생에서 어떤 줄기가 지나는지 정한다 */
  lane: string;
  children: TNode[];
  parent: TNode | null;
  /** 바깥을 감싼 container 수 (안쪽으로 들어갈수록 폭이 줄어든다) */
  cdepth: number;
  fp: number;
  /** 반복 횟수가 많을 때 두께를 줄이는 배율 */
  thin: number;
  /** 스펙의 thickness (하위에 상속) */
  tk: number;
}

/** 판의 세로 크기(H)와 깊이(D). 흐름은 왼쪽에서 오른쪽(+X)으로 간다. */
const H0 = 5.6;
const D0 = 3.4;
const INSET = 0.28;
const GAP = 0.3;
const PAD = 0.4;

const thinScale = (count: number) => (count <= 12 ? 1 : Math.max(0.25, 12 / count));

export function buildTree(model: ModelSpec): TNode {
  const root: TNode = {
    id: '',
    spec: { id: '', type: 'root' },
    type: 'root',
    label: model.name,
    kind: 'transparent',
    role: 'root',
    children: [],
    parent: null,
    cdepth: 0,
    fp: 1,
    thin: 1,
    tk: 1,
    lane: '',
  };
  root.children = model.graph.map((s) => make(s, root, join('', s.id)));
  return root;
}

const join = (a: string, b: string) => (a ? `${a}/${b}` : b);

function make(spec: NodeSpec, parent: TNode, id: string, labelSuffix = '', thin = 1): TNode {
  const def = typeDef(spec.type);
  const cdepth = parent.cdepth + (parent.kind === 'container' ? 1 : 0);
  const fp = spec.footprint ?? parent.fp;
  const tk = typeof spec.thickness === 'number' ? spec.thickness : parent.tk;
  const base = { id, spec, parent, cdepth, fp, thin, tk, lane: parent.lane, children: [] as TNode[] };

  if (spec.type === 'repeat') {
    const count = spec.count ?? 1;
    const body = spec.body ?? [];
    const unit = spec.unit ?? L('블록', 'Block');
    const node: TNode = { ...base, type: 'repeat', label: spec.label ?? unit, kind: 'transparent', role: 'repeat' };
    const t = thinScale(count);
    for (let i = 0; i < count; i++) {
      // 반복할 것이 층 하나면 그 층을 그대로 늘어놓고, 구조 노드(잔차 등)면 블록으로 감싼다
      if (body.length === 1 && !['residual', 'loop', 'parallel', 'repeat'].includes(body[0].type)) {
        node.children.push(make(body[0], node, `${id}/${body[0].id}#${i + 1}`, ` ${i + 1}`, t));
      } else {
        const instId = `${id}#${i + 1}`;
        const inst: TNode = {
          id: instId,
          spec: { id: instId, type: 'block', label: `${unit} ${i + 1}`, desc: spec.desc },
          type: 'block',
          label: `${unit} ${i + 1}`,
          kind: 'container',
          role: 'instance',
          children: [],
          parent: node,
          cdepth,
          fp,
          thin: t,
          tk,
          lane: node.lane,
        };
        inst.children = body.map((b) => make(b, inst, join(instId, b.id)));
        node.children.push(inst);
      }
    }
    return node;
  }

  // 갈래: 여러 줄기를 위아래로 나란히 놓는다 (인코더·디코더, 두 탑, Inception 가지 등)
  if (spec.type === 'parallel') {
    const node: TNode = { ...base, type: 'parallel', label: spec.label ?? L('갈래', 'Branches'), kind: 'transparent', role: 'parallel' };
    const branches = (spec.branches ?? []) as { id: string; label?: string; body: NodeSpec[] }[];
    node.children = branches.map((b) => {
      const laneId = join(id, b.id);
      const lane: TNode = {
        id: laneId,
        spec: { id: laneId, type: 'lane', label: b.label },
        type: 'lane',
        label: b.label ?? b.id,
        kind: 'transparent',
        role: 'lane',
        children: [],
        parent: node,
        cdepth,
        fp,
        thin: 1,
        tk,
        lane: laneId,
      };
      lane.children = b.body.map((c) => make(c, lane, join(laneId, c.id)));
      return lane;
    });
    return node;
  }

  if (spec.type === 'loop') {
    const node: TNode = { ...base, type: 'loop', label: spec.label ?? L('순환 구간', 'Loop'), kind: 'transparent', role: 'loop' };
    node.children = (spec.body ?? []).map((c) => make(c, node, join(id, c.id)));
    return node;
  }

  if (spec.type === 'residual') {
    const node: TNode = { ...base, type: 'residual', label: spec.label ?? L('잔차 연결', 'Residual connection'), kind: 'transparent', role: 'residual' };
    node.children = (spec.body ?? []).map((b) => make(b, node, join(id, b.id)));
    node.children.push(make({ id: 'add', type: 'add', label: L('잔차 더하기', 'Residual add') }, node, join(id, 'add')));
    return node;
  }

  const label = (spec.label ?? defaultLabel(spec, def.label)) + labelSuffix;

  if (spec.type === 'group') {
    const node: TNode = { ...base, type: 'group', label, kind: 'container' };
    node.children = (spec.body ?? []).map((b) => make(b, node, join(id, b.id)));
    return node;
  }

  const detail = spec.detail ?? def.detail?.(spec);
  if (detail && detail.length) {
    const node: TNode = { ...base, type: spec.type, label, kind: 'container' };
    node.children = detail.map((b) => make(b, node, join(id, b.id)));
    return node;
  }
  return { ...base, type: spec.type, label, kind: 'leaf' };
}

function defaultLabel(spec: NodeSpec, fallback: string): string {
  if (spec.type === 'norm' && typeof spec.variant === 'string') return spec.variant;
  if (spec.type === 'activation' && typeof spec.activation === 'string') return spec.activation;
  if (spec.type === 'conv' && typeof spec.kernel === 'number') return L(`${spec.kernel}×${spec.kernel} 합성곱`, `${spec.kernel}×${spec.kernel} conv`);
  return fallback;
}

/* ───────── 배치 ───────── */

export interface Box {
  node: TNode;
  /** 흐름 방향(X)의 중심 위치 */
  u: number;
  /** 흐름 방향 길이 (접힌 판이면 두께) */
  len: number;
  /** 세로 중심 (갈래 안에서는 0이 아니다) */
  v: number;
  /** 세로 크기 */
  H: number;
  /** 깊이 */
  D: number;
  mode: 'slab' | 'shell' | 'none';
}

export interface Layout {
  boxes: Map<string, Box>;
  length: number;
}

const isOpen = (n: TNode, expanded: Set<string>) =>
  n.kind === 'transparent' || (n.kind === 'container' && expanded.has(n.id));

function thickness(n: TNode): number {
  return typeDef(n.type).thick * n.thin * (n.type === 'add' ? 1 : n.tk);
}

function gapOf(n: TNode): number {
  if (n.role === 'repeat') return 0.2 * (n.children[0]?.thin ?? 1);
  return n.cdepth > 0 || n.kind === 'container' ? 0.22 : GAP;
}

/** 순환 구간은 되돌아가는 화살표가 보이도록 양옆을 조금 비운다 */
const padOf = (n: TNode) => (n.kind === 'transparent' ? (n.role === 'loop' ? 0.4 : n.role === 'parallel' ? 0.3 : 0) : PAD);

function lengthOf(n: TNode, expanded: Set<string>): number {
  if (!isOpen(n, expanded)) return thickness(n);
  if (n.role === 'parallel') return 2 * padOf(n) + Math.max(0, ...n.children.map((c) => lengthOf(c, expanded)));
  let len = 2 * padOf(n);
  n.children.forEach((c, i) => {
    len += lengthOf(c, expanded) + (i ? gapOf(n) : 0);
  });
  return len;
}

/** 갈래 사이의 세로 간격: 맨 바깥 갈래는 이름표와 화살표가 지나갈 자리를 넉넉히 둔다 */
const LANE_GAP_TOP = 1.9;
const LANE_GAP_IN = 0.35;
/** 맨 바깥 갈래 하나의 최소 높이 */
const LANE_MIN_H = 3;

/** 배치할 때 위에서 물려받는 세로 자리: 중심과, 크기 배율 1일 때의 높이 */
interface Ctx {
  v: number;
  hBase: number;
}

export function computeLayout(root: TNode, expanded: Set<string>): Layout {
  const boxes = new Map<string, Box>();
  const place = (n: TNode, u0: number, ctx: Ctx): number => {
    const len = lengthOf(n, expanded);
    const open = isOpen(n, expanded);
    const H = Math.max(0.6, ctx.hBase * n.fp - 2 * INSET * n.cdepth);
    boxes.set(n.id, {
      node: n,
      u: u0 + len / 2,
      len,
      v: ctx.v,
      H,
      D: Math.max(1, D0 * n.fp - 2 * INSET * n.cdepth),
      mode: n.kind === 'transparent' ? 'none' : open ? 'shell' : 'slab',
    });
    if (n.role === 'parallel') {
      // 갈래마다 세로 자리를 나눠 준다. 첫 갈래가 맨 위.
      const k = Math.max(1, n.children.length);
      const top = n.cdepth === 0;
      const gap = top ? LANE_GAP_TOP : LANE_GAP_IN;
      const room = ctx.hBase * n.fp - 2 * INSET * n.cdepth;
      // 묶음 안의 갈래도 한 줄에 최소 높이를 준다. 자리가 모자라면 감싼 묶음의 껍데기를 키운다
      const total = top ? Math.max(room, k * LANE_MIN_H + gap * (k - 1)) : Math.max(room - 0.3, k * 1.0 + gap * (k - 1));
      const laneH = (total - gap * (k - 1)) / k;
      if (!top) {
        let holder: TNode | null = n.parent;
        while (holder && holder.kind !== 'container') holder = holder.parent;
        const box = holder ? boxes.get(holder.id) : undefined;
        if (box) box.H = Math.max(box.H, total + 0.6);
      }
      n.children.forEach((lane, i) => {
        const v = ctx.v + total / 2 - laneH / 2 - i * (laneH + gap);
        // 갈래 안의 노드는 fp·cdepth를 다시 적용받으므로 그만큼 되돌려 준다
        place(lane, u0 + padOf(n), { v, hBase: (laneH + 2 * INSET * n.cdepth) / n.fp });
      });
    } else if (open) {
      let u = u0 + padOf(n);
      n.children.forEach((c, i) => {
        if (i) u += gapOf(n);
        u += place(c, u, ctx);
      });
    }
    return len;
  };
  const length = place(root, 0, { v: 0, hBase: H0 });
  return { boxes, length };
}

/** 이 노드를 펼쳤을 때의 길이 */
export function expandedLength(n: TNode, expanded: Set<string>): number {
  const s = new Set(expanded);
  s.add(n.id);
  return lengthOf(n, s);
}

/* ───────── 트리 도우미 ───────── */

export function walk(n: TNode, fn: (n: TNode) => void) {
  fn(n);
  n.children.forEach((c) => walk(c, fn));
}

export function findNode(root: TNode, id: string): TNode | null {
  let hit: TNode | null = null;
  walk(root, (n) => {
    if (n.id === id) hit = n;
  });
  return hit;
}

/** 구조 노드(반복·잔차·순환·갈래)의 맨 앞 또는 맨 뒤에 놓인, 실제 모양이 있는 노드 */
export function edgeNode(n: TNode, last: boolean): TNode {
  let cur = n;
  while (cur.kind === 'transparent' && cur.children.length) {
    if (cur.role === 'parallel') return cur; // 갈래 묶음은 대표가 없다
    cur = cur.children[last ? cur.children.length - 1 : 0];
  }
  return cur;
}

/** 바깥에서 안쪽 순서의 container 조상 (자신 제외) */
export function containerAncestors(n: TNode): TNode[] {
  const out: TNode[] = [];
  for (let p = n.parent; p; p = p.parent) if (p.kind === 'container') out.unshift(p);
  return out;
}

/** 아무것도 펼치지 않았을 때 보이는 순서대로의 단계 목록 (흐름 재생 단위) */
export function stagesOf(root: TNode): TNode[] {
  const out: TNode[] = [];
  const visit = (n: TNode) => {
    if (n.kind !== 'transparent') return void out.push(n);
    // 순환 구간은 같은 층을 여러 번 지나간다
    const passes = n.role === 'loop' ? Math.max(1, Number(n.spec.count) || 2) : 1;
    for (let i = 0; i < passes; i++) n.children.forEach(visit);
  };
  visit(root);
  return out;
}

export function hasType(n: TNode, type: string): boolean {
  let hit = false;
  walk(n, (c) => {
    if (c.type === type) hit = true;
  });
  return hit;
}

export function inSystem(n: TNode, system: string): boolean {
  let hit = false;
  walk(n, (c) => {
    if (c.kind !== 'transparent' && typeDef(c.type).system === system) hit = true;
  });
  return hit;
}

/** 접힌 container를 색 띠로 그리기 위한 구성 */
export function bandsOf(n: TNode): { color: string; t: number }[] {
  const out: { color: string; t: number }[] = [];
  const visit = (c: TNode) => {
    if (c.kind === 'transparent') return c.children.forEach(visit);
    if (c.type === 'add') return;
    const color = colorOf(c.type);
    const t = typeDef(c.type).thick;
    const last = out[out.length - 1];
    if (last && last.color === color) last.t += t;
    else out.push({ color, t });
  };
  n.children.forEach(visit);
  if (out.length <= 5) return out;
  // 띠가 너무 많으면 계통별로 합쳐 비율만 보여준다
  const merged: { color: string; t: number }[] = [];
  for (const b of out) {
    const hit = merged.find((m) => m.color === b.color);
    if (hit) hit.t += b.t;
    else merged.push({ ...b });
  }
  return merged;
}

/** 하위 전체의 파라미터 합. 계산할 수 없는 노드가 섞여 있으면 partial */
export function totalParams(n: TNode): { value: number; partial: boolean } | null {
  if (n.kind === 'leaf' || typeof n.spec.params === 'number' || (n.kind === 'container' && n.role !== 'instance' && n.type !== 'group')) {
    const v = ownParams(n.spec);
    return v === undefined ? null : { value: v, partial: false };
  }
  let value = 0;
  let partial = false;
  let any = false;
  for (const c of n.children) {
    const r = totalParams(c);
    if (r) {
      value += r.value;
      partial = partial || r.partial;
      any = true;
    } else partial = true;
  }
  return any ? { value, partial } : null;
}
