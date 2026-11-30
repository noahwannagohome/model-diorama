import { z } from 'zod';
import { L } from '../i18n';

/**
 * 모델 스펙 양식.
 * 모델 하나 = JSON 하나. `graph`는 입력에서 출력 방향으로 쌓이는 노드 목록이다.
 * 구조용 type 네 가지(repeat / residual / group / loop) 외에는 모두 레이어로 취급하며,
 * 레이어의 추가 속성(heads, dim, kernel …)은 노드에 그대로 적는다.
 */
export interface NodeSpec {
  id: string;
  type: string;
  label?: string;
  desc?: string;
  /** repeat: 반복 횟수, loop: 통과 횟수 */
  count?: number;
  /** repeat: 반복 단위 이름 (기본 "블록") */
  unit?: string;
  /** repeat / residual / group 의 내부 노드 */
  body?: NodeSpec[];
  /** parallel: 위아래로 나란히 놓을 갈래들 */
  branches?: { id: string; label?: string; body: NodeSpec[] }[];
  /** 레이어를 펼쳤을 때 보여줄 내부 구조 (없으면 타입 기본값) */
  detail?: NodeSpec[];
  /** 판 면의 크기 배율 (하위 노드에 상속) */
  footprint?: number;
  /** 판 두께 배율 (하위 노드에 상속) */
  thickness?: number;
  /** 파라미터 수를 직접 지정 */
  params?: number;
  [attr: string]: unknown;
}

export interface ExampleStep {
  pick: string;
  /** 고른 토큰의 번호 */
  id?: number;
  candidates: [string, number][];
}

export interface ExampleSpec {
  id: string;
  title: string;
  input: { kind: 'text' | 'image'; text?: string; units: string[]; /** 토큰 번호 (없으면 화면용 임의 번호) */ ids?: number[] };
  output: {
    kind: 'generate' | 'classify' | 'fill' | 'reconstruct';
    /** 어느 흐름에서 결과를 읽는지: 마지막 / 첫 번째 / 전체 평균 / n번째 */
    readout?: 'last' | 'first' | 'pooled' | number;
    steps: ExampleStep[];
  };
  /** 갈래 id 경로 → 그 갈래를 지나는 줄기. grow가 참이면 고른 토큰이 여기에 붙는다 */
  streams?: Record<string, { units: string[]; ids?: number[]; grow?: boolean }>;
  /** 최상위 노드 id → 그 단계에서 보여줄 설명 */
  notes?: Record<string, string>;
}

export interface ModelSpec {
  id: string;
  name: string;
  family?: string;
  /** 갤러리에서 고르는 묶음 (예: CNN, 트랜스포머) */
  group?: string;
  org?: string;
  year?: number;
  params?: string;
  summary?: string;
  graph: NodeSpec[];
  /** 멀리 떨어진 노드를 잇는 화살표. from·to는 노드 id를 /로 이은 경로 */
  links?: { from: string; to: string; label?: string }[];
  examples?: ExampleSpec[];
}

const RESERVED = ['settings', 'sidebar', 'customize', 'upgrade', 'downloads', 'tech'];

z.setErrorMap((issue, ctx) => {
  if (issue.code === 'invalid_type') {
    if (issue.received === 'undefined') return { message: L('필수 항목입니다', 'Required') };
    return { message: L(`${issue.expected} 형식이어야 합니다 (현재 ${issue.received})`, `Expected ${issue.expected}, received ${issue.received}`) };
  }
  if (issue.code === 'too_small' && issue.type === 'array')
    return { message: L(`항목이 최소 ${issue.minimum}개 필요합니다`, `Needs at least ${issue.minimum} item${Number(issue.minimum) === 1 ? '' : 's'}`) };
  return { message: ctx.defaultError };
});

const nodeSchema: z.ZodType<NodeSpec> = z.lazy(() =>
  z
    .object({
      id: z.string().regex(/^[A-Za-z0-9_-]+$/, L('id에는 영문·숫자·-·_ 만 쓸 수 있습니다', 'id may contain only letters, digits, - and _')),
      type: z.string().min(1),
      label: z.string().optional(),
      desc: z.string().optional(),
      count: z.number().int().min(1).max(200).optional(),
      unit: z.string().optional(),
      body: z.array(nodeSchema).min(1).optional(),
      branches: z
        .array(z.object({ id: z.string().regex(/^[A-Za-z0-9_-]+$/), label: z.string().optional(), body: z.array(nodeSchema).min(1) }))
        .min(2)
        .max(6)
        .optional(),
      detail: z.array(nodeSchema).min(1).optional(),
      footprint: z.number().min(0.15).max(2).optional(),
      thickness: z.number().min(0.3).max(3).optional(),
      params: z.number().nonnegative().optional(),
    })
    .passthrough()
    .superRefine((n, ctx) => {
      if ((n.type === 'repeat' || n.type === 'loop') && !n.count)
        ctx.addIssue({ code: 'custom', path: ['count'], message: L(`${n.type} 노드에는 count가 필요합니다`, `${n.type} node requires count`) });
      if (['repeat', 'residual', 'group', 'loop'].includes(n.type) && !n.body)
        ctx.addIssue({ code: 'custom', path: ['body'], message: L(`${n.type} 노드에는 body가 필요합니다`, `${n.type} node requires body`) });
      if (n.type === 'parallel' && !n.branches)
        ctx.addIssue({ code: 'custom', path: ['branches'], message: L('parallel 노드에는 branches가 필요합니다', 'parallel node requires branches') });
      for (const key of ['body', 'detail'] as const) {
        const seen = new Set<string>();
        (n[key] ?? []).forEach((c, i) => {
          if (seen.has(c.id))
            ctx.addIssue({ code: 'custom', path: [key, i, 'id'], message: L(`id "${c.id}"가 중복됩니다`, `Duplicate id "${c.id}"`) });
          seen.add(c.id);
        });
      }
    }),
) as z.ZodType<NodeSpec>;

const stepSchema = z.object({
  pick: z.string(),
  id: z.number().int().nonnegative().optional(),
  candidates: z.array(z.tuple([z.string(), z.number().min(0).max(1)])).min(1).max(8),
});

const exampleSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  input: z.object({
    kind: z.enum(['text', 'image']),
    text: z.string().optional(),
    units: z.array(z.string()).min(1).max(24),
    ids: z.array(z.number().int().nonnegative()).optional(),
  }),
  output: z.object({
    kind: z.enum(['generate', 'classify', 'fill', 'reconstruct']),
    readout: z.union([z.enum(['last', 'first', 'pooled']), z.number().int().min(0)]).optional(),
    steps: z.array(stepSchema).min(1).max(12),
  }),
  streams: z
    .record(z.object({ units: z.array(z.string()).min(1).max(24), ids: z.array(z.number().int().nonnegative()).optional(), grow: z.boolean().optional() }))
    .optional(),
  notes: z.record(z.string()).optional(),
});

const modelSchema = z
  .object({
    id: z
      .string()
      .regex(/^[a-z0-9-]+$/, L('id에는 영문 소문자·숫자·- 만 쓸 수 있습니다', 'id may contain only lowercase letters, digits and -'))
      .refine((v) => !RESERVED.includes(v) && !v.startsWith('comment-'), L('사용할 수 없는 id입니다', 'This id is reserved')),
    name: z.string().min(1),
    family: z.string().optional(),
    group: z.string().optional(),
    org: z.string().optional(),
    year: z.number().int().optional(),
    params: z.string().optional(),
    summary: z.string().optional(),
    graph: z.array(nodeSchema).min(1),
    links: z.array(z.object({ from: z.string().min(1), to: z.string().min(1), label: z.string().optional() })).optional(),
    examples: z.array(exampleSchema).optional(),
  })
  .superRefine((m, ctx) => {
    const seen = new Set<string>();
    m.graph.forEach((c, i) => {
      if (seen.has(c.id))
        ctx.addIssue({ code: 'custom', path: ['graph', i, 'id'], message: L(`id "${c.id}"가 중복됩니다`, `Duplicate id "${c.id}"`) });
      seen.add(c.id);
    });
  });

export type ParseResult = { ok: true; model: ModelSpec } | { ok: false; errors: string[] };

export function parseModel(raw: unknown): ParseResult {
  const r = modelSchema.safeParse(raw);
  if (r.success) return { ok: true, model: r.data as ModelSpec };
  const errors = r.error.issues.slice(0, 12).map((i) => {
    const path = i.path.length ? i.path.join(' › ') : L('(최상위)', '(top level)');
    return `${path}: ${i.message}`;
  });
  return { ok: false, errors };
}

export function parseModelText(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    return { ok: false, errors: [L(`JSON 문법 오류: ${(e as Error).message}`, `JSON syntax error: ${(e as Error).message}`)] };
  }
  return parseModel(raw);
}
