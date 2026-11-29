import type { NodeSpec } from './schema';

/** 계통: 레이어를 역할별로 묶은 색 분류 (해부학 앱의 '계통'에 해당) */
export interface SystemDef {
  key: string;
  label: string;
  color: string;
}

// 배색은 Transformer 논문 그림을 따른다: 어텐션 주황, 피드포워드 파랑, 정규화 노랑, 임베딩 분홍, 선형 보라, 소프트맥스 초록
export const SYSTEMS: SystemDef[] = [
  { key: 'input', label: '입력·임베딩', color: '#ee7fa6' },
  { key: 'attention', label: '어텐션', color: '#f5a34a' },
  { key: 'ff', label: '피드포워드', color: '#5aaeee' },
  { key: 'conv', label: '합성곱·풀링', color: '#2fbfae' },
  { key: 'rnn', label: '순환 셀', color: '#f08a7a' },
  { key: 'norm', label: '정규화', color: '#ecd35a' },
  { key: 'proj', label: '선형 투영', color: '#a58df0' },
  { key: 'op', label: '연산·연결', color: '#b4bfcd' },
  { key: 'output', label: '출력', color: '#7fd08f' },
  { key: 'group', label: '블록', color: '#5f6f92' },
];

const SYSTEM_BY_KEY = new Map(SYSTEMS.map((s) => [s.key, s]));

export interface LayerType {
  label: string;
  system: string;
  /** 접힌 상태의 두께 */
  thick: number;
  desc: string;
  /** 흐름 재생 중 이 단계에서 일어나는 일 (한 줄) */
  flow: string;
  /** 스펙에 detail이 없을 때 쓰는 기본 내부 구조 */
  detail?: (n: NodeSpec) => NodeSpec[];
}

const num = (v: unknown): number | undefined => (typeof v === 'number' ? v : undefined);

export const LAYER_TYPES: Record<string, LayerType> = {
  input: {
    label: '입력',
    system: 'input',
    thick: 0.4,
    desc: '모델에 들어가는 원본 데이터입니다.',
    flow: '입력이 모델로 들어갑니다.',
  },
  tokenizer: {
    label: '토크나이저',
    system: 'input',
    thick: 0.5,
    desc: '문장을 모델이 아는 조각(토큰)으로 나누고, 각 조각을 어휘 사전의 번호로 바꿉니다. 학습되는 가중치는 없습니다.',
    flow: '문장을 토큰 조각으로 나누고 번호를 붙입니다.',
  },
  embedding: {
    label: '임베딩',
    system: 'input',
    thick: 1.0,
    desc: '토큰 번호를 고정 길이 벡터로 바꾸는 표입니다. 비슷한 쓰임의 토큰은 가까운 벡터를 갖도록 학습됩니다.',
    flow: '각 토큰을 벡터로 바꿉니다.',
  },
  positional: {
    label: '위치 임베딩',
    system: 'input',
    thick: 0.4,
    desc: '토큰이 문장의 몇 번째인지 알려주는 벡터를 더합니다. 어텐션은 순서를 모르기 때문에 필요합니다.',
    flow: '각 벡터에 순서 정보를 더합니다.',
  },
  patchify: {
    label: '패치 분할',
    system: 'input',
    thick: 1.0,
    desc: '이미지를 일정한 크기의 조각으로 자르고, 조각마다 선형 투영으로 벡터를 만듭니다. 이후에는 조각을 토큰처럼 다룹니다.',
    flow: '이미지를 조각으로 잘라 각각 벡터로 바꿉니다.',
  },
  attention: {
    label: '셀프 어텐션',
    system: 'attention',
    thick: 1.0,
    desc: '각 토큰이 다른 토큰들을 얼마나 참고할지 점수를 매기고, 그 비율대로 정보를 가져와 섞습니다. 여러 헤드가 서로 다른 관계를 동시에 봅니다.',
    flow: '토큰끼리 서로를 참고해 문맥을 섞습니다.',
    detail: (n) => {
      const heads = num(n.heads) ?? 8;
      const dim = num(n.dim);
      return [
        {
          id: 'qkv',
          type: 'linear',
          label: 'Q·K·V 투영',
          desc: '각 토큰 벡터에서 질의(Query), 키(Key), 값(Value) 세 벡터를 만듭니다.',
          ...(dim ? { in: dim, out: dim * 3 } : {}),
        },
        {
          id: 'heads',
          type: 'heads',
          label: `어텐션 헤드 ×${heads}`,
          count: heads,
          desc: 'Query와 Key의 내적으로 토큰 쌍마다 점수를 내고, softmax로 비율을 만든 뒤 Value를 그 비율로 합칩니다. 헤드마다 독립적으로 계산합니다.',
          ...(dim ? { headDim: dim / heads } : {}),
          ...(n.mask ? { mask: n.mask } : {}),
        },
        {
          id: 'proj',
          type: 'linear',
          label: '출력 투영',
          desc: '모든 헤드의 결과를 이어 붙여 원래 차원으로 되돌립니다.',
          ...(dim ? { in: dim, out: dim } : {}),
        },
      ];
    },
  },
  heads: {
    label: '어텐션 헤드',
    system: 'attention',
    thick: 0.7,
    desc: '헤드마다 독립적으로 어텐션을 계산합니다.',
    flow: '헤드마다 토큰 쌍의 관련도를 계산합니다.',
  },
  mlp: {
    label: 'MLP',
    system: 'ff',
    thick: 1.0,
    desc: '토큰 하나하나에 따로 적용되는 2층 신경망입니다. 차원을 넓혔다가 다시 줄이면서 어텐션이 모은 정보를 가공합니다.',
    flow: '각 토큰의 표현을 따로따로 가공합니다.',
    detail: (n) => {
      const dim = num(n.dim);
      const hidden = num(n.hidden);
      const act = typeof n.activation === 'string' ? n.activation : 'GELU';
      return [
        { id: 'up', type: 'linear', label: '확장', ...(dim && hidden ? { in: dim, out: hidden } : {}) },
        { id: 'act', type: 'activation', label: act, activation: act },
        { id: 'down', type: 'linear', label: '축소', ...(dim && hidden ? { in: hidden, out: dim } : {}) },
      ];
    },
  },
  moe: {
    label: '전문가 혼합 (MoE)',
    system: 'ff',
    thick: 1.0,
    desc: '피드포워드 망을 여러 개(전문가) 두고, 토큰마다 그중 몇 개만 골라 씁니다. 전체 파라미터는 크지만 한 번에 계산하는 양은 적습니다.',
    flow: '토큰마다 맞는 전문가 몇 개를 골라 표현을 가공합니다.',
    detail: (n) => {
      const experts = num(n.experts) ?? 8;
      const active = num(n.active);
      return [
        {
          id: 'router',
          type: 'router',
          label: '라우터',
          desc: '토큰 벡터를 보고 전문가마다 점수를 매겨, 점수가 높은 몇 개를 고릅니다.',
          ...(active ? { active } : {}),
        },
        {
          id: 'experts',
          type: 'experts',
          label: `전문가 ×${experts}`,
          count: experts,
          desc: '각 전문가는 작은 피드포워드 망입니다. 고른 전문가들의 출력을 점수 비율로 합칩니다.',
          ...(active ? { active } : {}),
          ...(num(n.expertHidden) ? { hidden: num(n.expertHidden) } : {}),
        },
      ];
    },
  },
  router: {
    label: '라우터',
    system: 'op',
    thick: 0.4,
    desc: '입력을 어느 전문가에게 보낼지 정합니다.',
    flow: '토큰마다 쓸 전문가를 고릅니다.',
  },
  experts: {
    label: '전문가',
    system: 'ff',
    thick: 0.8,
    desc: '각자 다른 것을 배운 피드포워드 망들입니다.',
    flow: '고른 전문가들이 표현을 가공합니다.',
  },
  lstm: {
    label: 'LSTM',
    system: 'rnn',
    thick: 1.0,
    desc: '토큰을 하나씩 읽으며, 지금까지의 내용을 은닉 상태와 셀 상태 두 벡터에 담아 다음으로 넘깁니다. 게이트 네 개가 무엇을 잊고, 새로 쓰고, 내보낼지 정합니다.',
    flow: '토큰 하나를 읽고 기억(은닉·셀 상태)을 갱신합니다.',
    detail: (n) => {
      const h = num(n.hidden);
      const x = num(n.input);
      return [
        { id: 'w', type: 'linear', label: '게이트 계산', desc: '지금 입력과 이전 은닉 상태를 이어 붙여, 게이트 네 개의 값을 한 번에 계산합니다.', ...(h && x ? { in: x + h, out: 4 * h } : {}) },
        { id: 'gates', type: 'gates', label: '게이트 ×4', count: 4, desc: '망각(무엇을 잊을지), 입력(무엇을 새로 쓸지), 후보(쓸 내용), 출력(무엇을 내보낼지) 네 가지입니다.' },
        { id: 'cell', type: 'cellupdate', label: '셀 상태 갱신', desc: '새 셀 상태 = 망각 × 이전 셀 상태 + 입력 × 후보. 곱하고 더하기만 하므로 오래된 정보가 멀리까지 전해집니다.' },
        { id: 'out', type: 'activation', label: '은닉 상태 내보내기', activation: 'tanh', desc: '은닉 상태 = 출력 × tanh(셀 상태)' },
      ];
    },
  },
  gru: {
    label: 'GRU',
    system: 'rnn',
    thick: 1.0,
    desc: 'LSTM을 단순하게 만든 순환 셀입니다. 은닉 상태 하나만 넘기고, 게이트 두 개(갱신, 초기화)로 무엇을 유지하고 바꿀지 정합니다.',
    flow: '토큰 하나를 읽고 은닉 상태를 갱신합니다.',
  },
  gates: {
    label: '게이트',
    system: 'rnn',
    thick: 0.7,
    desc: '0에서 1 사이의 값으로 정보를 얼마나 통과시킬지 정하는 문입니다.',
    flow: '게이트가 통과시킬 양을 정합니다.',
  },
  cellupdate: {
    label: '상태 갱신',
    system: 'op',
    thick: 0.4,
    desc: '게이트의 값에 따라 기억을 고칩니다.',
    flow: '기억을 고칩니다.',
  },
  crossattention: {
    label: '크로스 어텐션',
    system: 'attention',
    thick: 1.0,
    desc: '질의는 이쪽 줄기에서, K와 V는 다른 줄기(예: 인코더의 출력)에서 가져오는 어텐션입니다. 두 줄기를 잇는 통로입니다.',
    flow: '다른 줄기의 출력을 참고해 정보를 가져옵니다.',
  },
  concat: {
    label: '이어 붙이기',
    system: 'op',
    thick: 0.3,
    desc: '여러 갈래의 결과를 채널 방향으로 나란히 이어 붙입니다. 학습되는 가중치는 없습니다.',
    flow: '갈래들의 결과를 이어 붙입니다.',
  },
  similarity: {
    label: '유사도',
    system: 'output',
    thick: 0.4,
    desc: '두 벡터가 얼마나 같은 방향을 가리키는지(코사인 유사도) 잽니다.',
    flow: '두 벡터가 얼마나 닮았는지 잽니다.',
  },
  deconv: {
    label: '전치 합성곱',
    system: 'conv',
    thick: 0.8,
    desc: '합성곱을 거꾸로 해서 해상도를 키웁니다. 작은 특징 맵에서 큰 이미지를 만들어 낼 때 씁니다.',
    flow: '해상도를 키우며 무늬를 그려 넣습니다.',
  },
  flatten: {
    label: '펼치기',
    system: 'op',
    thick: 0.3,
    desc: '여러 차원으로 놓인 숫자를 한 줄로 폅니다. 학습되는 가중치는 없습니다.',
    flow: '숫자를 한 줄로 폅니다.',
  },
  sample: {
    label: '샘플링',
    system: 'op',
    thick: 0.5,
    desc: '평균과 분산으로 정해지는 분포에서 값을 하나 뽑습니다.',
    flow: '분포에서 잠재 벡터를 하나 뽑습니다.',
  },
  lrn: {
    label: '국소 응답 정규화 (LRN)',
    system: 'norm',
    thick: 0.26,
    desc: '이웃한 채널의 값으로 나눠, 유독 큰 값이 주변을 누르게 합니다. 학습되는 가중치가 없고, 이후 모델에서는 거의 쓰이지 않습니다.',
    flow: '이웃 채널끼리 크기를 견줘 조정합니다.',
  },
  norm: {
    label: '정규화',
    system: 'norm',
    thick: 0.3,
    desc: '값의 크기를 일정한 범위로 맞춰 학습과 계산을 안정시킵니다.',
    flow: '값의 크기를 고르게 맞춥니다.',
  },
  conv: {
    label: '합성곱',
    system: 'conv',
    thick: 0.8,
    desc: '작은 필터를 이미지 위로 밀고 가며 주변 픽셀의 패턴을 뽑아냅니다. 같은 필터를 모든 위치에 씁니다.',
    flow: '필터로 주변 패턴을 뽑아냅니다.',
  },
  pool: {
    label: '풀링',
    system: 'conv',
    thick: 0.26,
    desc: '주변 값을 하나로 줄여 해상도를 낮춥니다. 학습되는 가중치는 없습니다.',
    flow: '해상도를 줄여 요약합니다.',
  },
  linear: {
    label: '선형 층',
    system: 'proj',
    thick: 1.0,
    desc: '벡터에 가중치 행렬을 곱하고 편향을 더해 다른 차원의 벡터로 바꿉니다.',
    flow: '벡터를 다른 차원으로 변환합니다.',
  },
  unembed: {
    label: '출력 투영',
    system: 'proj',
    thick: 1.0,
    desc: '마지막 벡터를 어휘 전체에 대한 점수(logit)로 바꿉니다.',
    flow: '벡터를 어휘 전체의 점수로 바꿉니다.',
  },
  activation: {
    label: '활성 함수',
    system: 'op',
    thick: 0.26,
    desc: '값에 비선형 함수를 적용합니다. 이것이 없으면 여러 층을 쌓아도 한 층과 같아집니다.',
    flow: '비선형 함수를 적용합니다.',
  },
  add: {
    label: '잔차 더하기',
    system: 'op',
    thick: 0.56,
    desc: '옆길로 건너온 원래 값과 방금 계산한 값을 더합니다. 덕분에 층을 깊게 쌓아도 정보와 기울기가 잘 흐릅니다.',
    flow: '건너온 원래 값과 더합니다.',
  },
  dropout: {
    label: '드롭아웃',
    system: 'op',
    thick: 0.2,
    desc: '학습할 때만 일부 값을 무작위로 0으로 만들어 과적합을 줄입니다.',
    flow: '(추론 때는 그대로 통과합니다.)',
  },
  softmax: {
    label: '소프트맥스',
    system: 'output',
    thick: 0.26,
    desc: '점수들을 합이 1인 확률로 바꿉니다.',
    flow: '점수를 확률로 바꿉니다.',
  },
  output: {
    label: '출력',
    system: 'output',
    thick: 0.4,
    desc: '모델의 최종 결과입니다.',
    flow: '결과가 나옵니다.',
  },
  block: {
    label: '블록',
    system: 'group',
    thick: 1.25,
    desc: '같은 구조가 반복되는 한 단위입니다. 펼치면 안쪽 레이어가 보입니다.',
    flow: '블록을 통과합니다.',
  },
  group: {
    label: '묶음',
    system: 'group',
    thick: 1.25,
    desc: '여러 레이어의 묶음입니다.',
    flow: '묶음을 통과합니다.',
  },
};

const FALLBACK: LayerType = {
  label: '레이어',
  system: 'op',
  thick: 0.5,
  desc: '',
  flow: '이 레이어를 통과합니다.',
};

export function typeDef(type: string): LayerType {
  return LAYER_TYPES[type] ?? { ...FALLBACK, label: type };
}

export function systemOf(type: string): SystemDef {
  return SYSTEM_BY_KEY.get(typeDef(type).system) ?? SYSTEMS[6];
}

export function colorOf(type: string): string {
  return systemOf(type).color;
}

/** 속성 이름의 한국어 표기 */
export const ATTR_LABELS: Record<string, string> = {
  heads: '헤드 수',
  headDim: '헤드당 차원',
  dim: '차원',
  hidden: '은닉 차원',
  vocab: '어휘 크기',
  maxLen: '최대 길이',
  kernel: '커널',
  stride: '스트라이드',
  cin: '입력 채널',
  cout: '출력 채널',
  in: '입력 차원',
  out: '출력 차원',
  activation: '활성 함수',
  variant: '종류',
  mask: '마스크',
  patch: '패치 크기',
  patches: '패치 수',
  tied: '가중치 공유',
  resolution: '해상도',
  count: '개수',
  dModel: '차원',
  kvHeads: 'K·V 헤드 수',
  input: '입력 크기',
  directions: '방향 수',
  window: '창 크기',
  depthwise: '채널별로 따로',
  expand: '확장 배율',
  bias: '편향',
  experts: '전문가 수',
  active: '토큰당 사용',
  expertHidden: '전문가 은닉 차원',
  sharedExperts: '공유 전문가',
  kvRank: 'KV 저랭크 차원',
  layers: '층 수',
};

const STRUCT_KEYS = new Set(['id', 'type', 'label', 'desc', 'body', 'detail', 'unit', 'footprint', 'thickness', 'params', 'recurrent']);

export function attrsOf(spec: NodeSpec): [string, string][] {
  const rows: [string, string][] = [];
  for (const [k, v] of Object.entries(spec)) {
    if (STRUCT_KEYS.has(k) || v === undefined || v === null || typeof v === 'object') continue;
    let text: string;
    if (typeof v === 'boolean') text = v ? '예' : '아니오';
    else if (typeof v === 'number') text = v.toLocaleString('en-US');
    else text = String(v);
    rows.push([ATTR_LABELS[k] ?? k, text]);
  }
  return rows;
}

/** 속성으로 계산할 수 있으면 파라미터 수를 추정한다 */
export function ownParams(spec: NodeSpec): number | undefined {
  if (typeof spec.params === 'number') return spec.params;
  const g = (k: string) => num(spec[k]);
  switch (spec.type) {
    case 'embedding':
      return g('vocab') && g('dim') ? g('vocab')! * g('dim')! : undefined;
    case 'positional':
      return spec.learned === false ? 0 : g('maxLen') && g('dim') ? g('maxLen')! * g('dim')! : undefined;
    case 'attention':
    case 'crossattention':
      return g('dim') ? 4 * g('dim')! * g('dim')! + 4 * g('dim')! : undefined;
    case 'mlp':
      return g('dim') && g('hidden') ? 2 * g('dim')! * g('hidden')! + g('dim')! + g('hidden')! : undefined;
    case 'lstm':
    case 'gru': {
      // 게이트 수 × (입력 + 은닉 + 편향) × 은닉, 양방향이면 두 배
      const gatesN = spec.type === 'lstm' ? 4 : 3;
      return g('input') && g('hidden') ? gatesN * (g('input')! + g('hidden')! + 1) * g('hidden')! * (g('directions') ?? 1) : undefined;
    }
    case 'norm':
      return g('dim') ? 2 * g('dim')! : g('channels') ? 2 * g('channels')! : undefined;
    case 'linear':
      return g('in') && g('out') ? g('in')! * g('out')! + g('out')! : undefined;
    case 'unembed':
      if (spec.tied) return 0;
      return g('dim') && g('vocab') ? g('dim')! * g('vocab')! : undefined;
    case 'conv':
    case 'deconv':
    case 'patchify': {
      const k = g('kernel') ?? g('patch');
      return k && g('cin') && g('cout') ? k * k * g('cin')! * g('cout')! + (spec.bias ? g('cout')! : 0) : undefined;
    }
    case 'tokenizer':
    case 'concat':
    case 'gates':
    case 'cellupdate':
    case 'similarity':
    case 'flatten':
    case 'sample':
    case 'lrn':
    case 'pool':
    case 'activation':
    case 'add':
    case 'dropout':
    case 'softmax':
      return 0;
    default:
      return undefined;
  }
}

export function formatParams(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(n);
}

/** 학습되는 가중치가 있는 종류. 화면에서 앞면을 행렬로 그린다. */
const WEIGHTED = new Set([
  'embedding', 'positional', 'patchify', 'attention', 'heads', 'mlp', 'moe', 'experts', 'router', 'lstm', 'gru',
  'norm', 'conv', 'deconv', 'crossattention', 'linear', 'unembed', 'block', 'group',
]);
export const hasWeights = (type: string) => WEIGHTED.has(type);

const n = (v: unknown) => (typeof v === 'number' ? v.toLocaleString('en-US') : undefined);

/** 판에 새길 가중치 크기 표기 (알 수 있을 때만) */
export function dimsOf(spec: NodeSpec): string {
  const d = n(spec.dim) ?? n(spec.dModel);
  switch (spec.type) {
    case 'tokenizer':
      return n(spec.vocab) ? `어휘 ${n(spec.vocab)}` : '';
    case 'embedding':
      return n(spec.vocab) && d ? `${n(spec.vocab)} × ${d}` : '';
    case 'positional':
      return n(spec.maxLen) && d ? `${n(spec.maxLen)} × ${d}` : '';
    case 'attention':
      return [n(spec.heads) ? `헤드 ${n(spec.heads)}` : '', d ? `${d} × ${d}` : ''].filter(Boolean).join(' · ');
    case 'mlp':
      return d && n(spec.hidden) ? `${d} → ${n(spec.hidden)} → ${d}` : '';
    case 'moe':
      return n(spec.experts) ? `전문가 ${n(spec.experts)}${n(spec.active) ? ` 중 ${n(spec.active)}` : ''}` : '';
    case 'linear':
      return n(spec.in) && n(spec.out) ? `${n(spec.in)} × ${n(spec.out)}` : '';
    case 'unembed':
      return d && n(spec.vocab) ? `${d} × ${n(spec.vocab)}` : '';
    case 'conv':
    case 'deconv':
      return n(spec.cin) && n(spec.cout) ? `${n(spec.cin)} → ${n(spec.cout)}` : '';
    case 'crossattention':
      return [n(spec.heads) ? `헤드 ${n(spec.heads)}` : '', d ? `${d} × ${d}` : ''].filter(Boolean).join(' · ');
    case 'patchify':
      return n(spec.patch) && n(spec.cout) ? `${n(spec.patch)}×${n(spec.patch)} → ${n(spec.cout)}` : '';
    case 'lstm':
    case 'gru':
      return n(spec.input) && n(spec.hidden) ? `${n(spec.input)} + ${n(spec.hidden)} → ${n(spec.hidden)}` : '';
    case 'norm':
      return d ?? n(spec.channels) ?? '';
    default:
      return '';
  }
}

/** 이 단계에서 값에 일어나는 계산 (한 줄 수식) */
export const OPS: Record<string, string> = {
  input: '원본 데이터',
  tokenizer: '문장 → 토큰 조각 → 번호(ID)',
  embedding: 'x = E[ID]   표에서 그 번호의 줄을 꺼냄',
  positional: 'x = x + P[위치]',
  patchify: 'x = W · 조각의 픽셀 + b',
  norm: 'x = γ · (x − 평균) / 표준편차 + β',
  attention: 'x = softmax(Q·Kᵀ / √d) · V',
  heads: '헤드마다 softmax(Q·Kᵀ / √d) · V',
  mlp: 'x = W₂ · f(W₁ · x)',
  moe: 'x = Σ gᵢ · 전문가ᵢ(x)   고른 전문가만',
  router: 'g = 상위 k개(W · x)',
  experts: 'x = Σ gᵢ · 전문가ᵢ(x)',
  conv: 'y = Σ 필터 × 주변 값',
  pool: 'y = 주변 값의 최대 또는 평균',
  linear: 'y = W · x + b',
  unembed: '점수 = W · x   어휘마다 하나씩',
  activation: 'y = f(x)',
  add: 'x = x + (방금 계산한 값)',
  dropout: '추론 때는 그대로 통과',
  flatten: '격자 → 한 줄',
  lstm: 'c = f·c + i·g,   h = o·tanh(c)',
  gru: 'h = (1 − z)·h + z·h̃',
  gates: '게이트 = sigmoid(W · [x, h])',
  cellupdate: 'c = f·c + i·g',
  crossattention: 'x = softmax(Q·K′ᵀ / √d) · V′   K′, V′는 다른 줄기의 것',
  concat: 'y = [a, b, c, …]',
  similarity: '닮은 정도 = a·b ÷ (|a| |b|)',
  deconv: 'y = 필터를 펼쳐 놓으며 더하기',
  sample: 'z = 평균 + 표준편차 × 무작위 값',
  lrn: 'x = x ÷ (이웃 채널 값의 크기)',
  softmax: 'p = exp(점수) / Σ exp(점수)',
  output: '결과',
};
