import { useEffect, useMemo, useRef, useState } from 'react';
import type { ExampleSpec, ModelSpec } from '../spec/schema';
import { OPS, SYSTEMS, attrsOf, formatParams, systemOf, typeDef } from '../spec/registry';
import { containerAncestors, hasType, totalParams, walk, type TNode } from '../layout/layout';
import { ModelView } from '../three/ModelView';
import { Flow, PICK_COLOR, SHOWN_DIMS, UNIT_COLORS, valueColor, type FlowState, type FlowValue } from '../three/Flow';

function useNarrow() {
  const [narrow, setNarrow] = useState(() => matchMedia('(max-width: 760px)').matches);
  useEffect(() => {
    const mq = matchMedia('(max-width: 760px)');
    const on = () => setNarrow(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return narrow;
}

interface Props {
  model: ModelSpec;
  onBack: () => void;
}

export function Viewer({ model, onBack }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const flowLayerRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<ModelView | null>(null);
  const [sel, setSel] = useState<TNode | null>(null);
  const [focus, setFocus] = useState<TNode | null>(null);
  const [system, setSystem] = useState<string | null>(null);
  const [showSpec, setShowSpec] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [failed, setFailed] = useState(false);
  const [flat, setFlat] = useState(false);
  const narrow = useNarrow();

  useEffect(() => {
    let v: ModelView;
    try {
      v = new ModelView(stageRef.current!, labelRef.current!, model, { onSelect: setSel, onFocus: setFocus });
    } catch {
      setFailed(true);
      return;
    }
    setView(v);
    return () => {
      v.dispose();
      setView(null);
    };
  }, [model]);

  useEffect(() => {
    view?.setSystemFilter(system);
  }, [view, system]);

  useEffect(() => {
    view?.setFlat(flat);
  }, [view, flat]);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || showSpec) return;
      if (view?.selected) view.select(null);
      else view?.focusUp();
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [view, showSpec]);

  const systems = useMemo(() => {
    if (!view) return [];
    const used = new Set<string>();
    walk(view.root, (n) => {
      if (n.kind !== 'transparent' && n.type !== 'block' && n.type !== 'group') used.add(typeDef(n.type).system);
    });
    return SYSTEMS.filter((s) => used.has(s.key));
  }, [view]);

  const crumbs = focus ? [...containerAncestors(focus), focus] : [];

  const info = (
    <aside className={`panel panel-left${narrow && !showInfo ? ' is-hidden' : ''}`} aria-label="모델 정보">
      <p className="eyebrow">{model.family ?? '모델'}</p>
      <h1 className="model-name">{model.name}</h1>
      <dl className="facts">
        {model.params && (
          <div>
            <dt>파라미터</dt>
            <dd>{model.params}</dd>
          </div>
        )}
        {model.year && (
          <div>
            <dt>발표</dt>
            <dd>{model.year}</dd>
          </div>
        )}
        {model.org && (
          <div>
            <dt>만든 곳</dt>
            <dd>{model.org}</dd>
          </div>
        )}
      </dl>
      {model.summary && <p className="summary">{model.summary}</p>}
      <h2 className="panel-h">계통</h2>
      <p className="panel-hint">하나를 고르면 그 계통만 남기고 나머지는 흐리게 합니다.</p>
      <ul className="systems">
        {systems.map((s) => (
          <li key={s.key}>
            <button
              type="button"
              className={`sys${system === s.key ? ' is-on' : ''}`}
              aria-pressed={system === s.key}
              onClick={() => setSystem(system === s.key ? null : s.key)}
            >
              <i style={{ background: s.color }} />
              {s.label}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-quiet btn-wide" onClick={() => setShowSpec(true)}>
        이 모델의 스펙 보기
      </button>
    </aside>
  );

  const inspector = sel && view && (
    <Inspector
      node={sel}
      focused={focus === sel}
      onOpen={() => view.setFocus(sel, true)}
      onCloseNode={() => view.focusUp()}
      onDismiss={() => view.select(null)}
    />
  );

  return (
    <div className="viewer">
      <div className="viewer-stage" ref={stageRef} />
      <div className="vignette" />
      <div className="labels" ref={labelRef} />
      <div className="labels flow-labels" ref={flowLayerRef} />

      <header className="topbar">
        <button type="button" className="btn btn-quiet" onClick={onBack}>
          ← 갤러리
        </button>
        <nav className="crumbs" aria-label="현재 위치">
          <button type="button" className={crumbs.length ? '' : 'is-here'} onClick={() => view?.setFocus(null, true)}>
            {model.name}
          </button>
          {crumbs.map((c, i) => (
            <span key={c.id}>
              <i>›</i>
              <button
                type="button"
                className={i === crumbs.length - 1 ? 'is-here' : ''}
                onClick={() => view?.setFocus(c, true)}
              >
                {c.label}
              </button>
            </span>
          ))}
        </nav>
        <div className="seg" role="group" aria-label="보기 방식">
          <button type="button" className={flat ? '' : 'is-on'} aria-pressed={!flat} onClick={() => setFlat(false)}>
            3D
          </button>
          <button type="button" className={flat ? 'is-on' : ''} aria-pressed={flat} onClick={() => setFlat(true)}>
            2D
          </button>
        </div>
        {narrow && (
          <button type="button" className="btn btn-quiet" aria-expanded={showInfo} onClick={() => setShowInfo(!showInfo)}>
            {showInfo ? '정보 닫기' : '정보'}
          </button>
        )}
      </header>

      {info}

      {!narrow && (
        <div className="panel-right-slot">
          {inspector || (
            <aside className="panel panel-hintcard">
              <h2 className="panel-h">살펴보는 방법</h2>
              <ul>
                <li>끌어서 돌리고, 휠이나 두 손가락으로 확대합니다. 2D에서는 끌면 옆으로 움직입니다.</li>
                <li>판을 누르면 설명이 나옵니다.</li>
                <li>
                  이름 옆에 <b>+</b>가 있는 판은 두 번 누르거나 가까이 확대하면 안쪽이 열립니다.
                </li>
              </ul>
            </aside>
          )}
        </div>
      )}

      <div className="dock">
        {narrow && inspector}
        {view && flowLayerRef.current && <FlowBar view={view} model={model} layer={flowLayerRef.current} />}
      </div>

      {failed && (
        <div className="fail">
          <p>이 기기에서는 3D 화면(WebGL)을 열 수 없습니다. 다른 브라우저나 기기에서 다시 열어 주세요.</p>
        </div>
      )}
      {showSpec && <SpecDialog model={model} onClose={() => setShowSpec(false)} />}
    </div>
  );
}

/* ───────── 선택한 노드 설명 ───────── */

function Inspector(props: {
  node: TNode;
  focused: boolean;
  onOpen: () => void;
  onCloseNode: () => void;
  onDismiss: () => void;
}) {
  const { node } = props;
  const def = typeDef(node.type);
  const sys = systemOf(node.type);
  const own = node.spec.desc;
  const repeatDesc = node.role === 'instance' ? node.parent?.spec.desc : undefined;
  // 일부만 계산된 합이 0이면 '없음'으로 오해되므로 표시하지 않는다
  const rawParams = totalParams(node);
  const params = rawParams && rawParams.value === 0 && rawParams.partial ? null : rawParams;
  const attrs = attrsOf(node.spec);
  return (
    <aside className="panel panel-inspector" aria-label="선택한 부분">
      <div className="insp-head">
        <span className="chip">
          <i style={{ background: sys.color }} />
          {def.label}
        </span>
        <button type="button" className="icon-btn" onClick={props.onDismiss} aria-label="선택 해제">
          ✕
        </button>
      </div>
      <h2 className="insp-title">{node.label}</h2>
      {(own || repeatDesc) && <p className="insp-desc">{own || repeatDesc}</p>}
      {def.desc && def.desc !== own && <p className="insp-desc insp-general">{def.desc}</p>}
      {(attrs.length > 0 || params) && (
        <dl className="attrs">
          {attrs.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
          {params && (
            <div>
              <dt>파라미터</dt>
              <dd>
                {params.value === 0 ? '없음' : `${params.partial ? '약 ' : ''}${formatParams(params.value)}`}
              </dd>
            </div>
          )}
        </dl>
      )}
      {node.kind === 'container' &&
        (props.focused ? (
          <button type="button" className="btn btn-wide" onClick={props.onCloseNode}>
            접기
          </button>
        ) : (
          <button type="button" className="btn btn-primary btn-wide" onClick={props.onOpen}>
            안쪽 펼쳐 보기
          </button>
        ))}
    </aside>
  );
}

/* ───────── 흐름 재생 ───────── */

function stageCaption(stage: TNode, ex: ExampleSpec): string {
  const top = stage.id.split(/[/#]/)[0];
  const note = ex.notes?.[top];
  if (note) return note;
  if (stage.type === 'block' || stage.type === 'group') {
    if (hasType(stage, 'attention') && hasType(stage, 'mlp'))
      return '어텐션으로 서로를 참고해 문맥을 섞은 뒤, MLP로 각 표현을 가공합니다.';
    if (hasType(stage, 'conv')) return '합성곱으로 패턴을 뽑아내고, 건너온 원래 값과 더합니다.';
  }
  return typeDef(stage.type).flow;
}

const showToken = (t: string) => t.replace(/^ /, '·');

/** 이 단계에서 값에 일어나는 계산 */
function stageFormula(stage: TNode): string {
  if (stage.type === 'block' || stage.type === 'group') {
    const ff = hasType(stage, 'moe') ? 'MoE' : hasType(stage, 'mlp') ? 'MLP' : '';
    if (hasType(stage, 'attention') && ff) return `x = x + Attn(Norm(x)),   x = x + ${ff}(Norm(x))`;
    if (hasType(stage, 'conv')) return 'x = f(x + Conv(x))';
    return '';
  }
  return OPS[stage.type] ?? '';
}

/** 모델의 은닉 차원과 어휘 크기 (스펙에 적혀 있을 때) */
function modelSizes(root: TNode): { dim?: number; vocab?: number } {
  let dim: number | undefined;
  let vocab: number | undefined;
  walk(root, (n) => {
    const d = n.spec.dim ?? n.spec.dModel;
    if (dim === undefined && typeof d === 'number') dim = d;
    if (vocab === undefined && typeof n.spec.vocab === 'number') vocab = n.spec.vocab;
  });
  return { dim, vocab };
}

/** 그 단계에서 줄기 하나의 숫자 개수. 단계에 적혀 있지 않으면 같은 갈래의 앞 단계에서 찾는다 */
function stageDim(view: ModelView, index: number): number | undefined {
  const lane = view.stages[index]?.lane;
  for (let i = index; i >= 0 && view.stages[i].lane === lane; i--) {
    let dim: number | undefined;
    walk(view.stages[i], (n) => {
      const d = n.spec.dim ?? n.spec.dModel;
      if (dim === undefined && typeof d === 'number') dim = d;
    });
    if (dim !== undefined) return dim;
  }
  return undefined;
}

const fmt = (n: number) => n.toLocaleString('en-US');

function ValueView(props: { value: FlowValue; sizes: { dim?: number; vocab?: number } }) {
  const { value, sizes } = props;
  if (value.kind === 'text')
    return (
      <>
        <p className="flow-label">지금 값 · 글자</p>
        <p className="val-text">“{value.text}”</p>
        <p className="val-note">아직 모델이 다룰 수 없는 글자 그대로입니다.</p>
      </>
    );
  if (value.kind === 'ids')
    return (
      <>
        <p className="flow-label">지금 값 · 토큰 번호 [{value.ids.length}]</p>
        <div className="val-ids">
          {value.ids.map((id, i) => (
            <span key={i}>
              <b>{fmt(id)}</b>
              {showToken(value.tokens[i])}
            </span>
          ))}
        </div>
        <p className="val-note">
          어휘 사전{sizes.vocab ? `(${fmt(sizes.vocab)}개)` : ''}에서 각 조각이 몇 번째인지입니다.
          {value.made ? ' 여기 번호는 화면용으로 만든 예시입니다.' : ''}
        </p>
      </>
    );
  if (value.kind === 'vector')
    return (
      <>
        <p className="flow-label">
          지금 값 · 벡터 {sizes.dim ? `[${value.count} × ${fmt(sizes.dim)}]` : `[${value.count}줄]`}
        </p>
        <div className="val-vec">
          {value.values.map((v, i) => (
            <span key={i} style={{ background: `#${valueColor(v).getHexString()}` }}>
              {v >= 0 ? '+' : '−'}
              {Math.abs(v).toFixed(2)}
            </span>
          ))}
          <em>…</em>
        </div>
        <p className="val-note">
          ‘{showToken(value.token)}’ 줄의 {sizes.dim ? `${fmt(sizes.dim)}개 숫자 중 ` : ''}앞 {SHOWN_DIMS}개 (화면용 예시 값)
        </p>
      </>
    );
  if (value.kind === 'logits')
    return (
      <>
        <p className="flow-label">지금 값 · 점수 {sizes.vocab ? `[${fmt(sizes.vocab)}]` : ''}</p>
        <ul className="cands">
          {value.rows.map(([label, z]) => (
            <li key={label}>
              <span className="cand-label">{showToken(label)}</span>
              <span className="cand-bar">
                <i style={{ width: `${Math.max(4, (z / value.rows[0][1]) * 100)}%` }} />
              </span>
              <span className="cand-p">{z.toFixed(1)}</span>
            </li>
          ))}
        </ul>
        <p className="val-note">어휘마다 점수가 하나씩 나옵니다. 높은 것 몇 개만 표시 (예시 값)</p>
      </>
    );
  return null;
}

const REVEAL_TEXT = {
  generate: '마지막 토큰 자리의 확률에서 다음 토큰 하나를 고릅니다. 고른 토큰은 입력 뒤에 붙습니다.',
  classify: '확률이 가장 높은 분류가 답이 됩니다.',
  fill: '가려진 자리의 확률에서 가장 그럴듯한 단어를 고릅니다.',
  reconstruct: '잠재 벡터에서 원래 입력과 닮은 것을 다시 만들어 냅니다.',
} as const;

const OUTPUT_TITLE = { generate: '다음 토큰 후보', classify: '분류 결과', fill: '빈칸 후보', reconstruct: '복원 결과' } as const;

function FlowBar({ view, model, layer }: { view: ModelView; model: ModelSpec; layer: HTMLElement }) {
  const examples = model.examples ?? [];
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [state, setState] = useState<FlowState | null>(null);
  const flowRef = useRef<Flow | null>(null);
  const tRef = useRef(0);
  const scrubRef = useRef<HTMLInputElement>(null);
  const live = useRef({ playing: false, speed: 1, active: false });
  live.current = { playing, speed, active: state !== null };
  const ex = examples[idx];

  useEffect(() => {
    if (!ex) return;
    const flow = new Flow(view, ex, layer);
    flowRef.current = flow;
    tRef.current = 0;
    setState(null);
    setPlaying(false);
    view.onTick = (dt) => {
      const l = live.current;
      if (!l.active) return;
      if (l.playing) {
        tRef.current = Math.min(flow.total, tRef.current + dt * l.speed);
        if (tRef.current >= flow.total) setPlaying(false);
      }
      flow.render(tRef.current);
      const s = flow.stateAt(tRef.current);
      setState((p) =>
        p && p.pass === s.pass && p.stage === s.stage && p.phase === s.phase && p.revealed === s.revealed && p.tick === s.tick && p.reading === s.reading ? p : s,
      );
      if (scrubRef.current && document.activeElement !== scrubRef.current)
        scrubRef.current.value = String(Math.round((tRef.current / flow.total) * 1000));
    };
    return () => {
      view.onTick = null;
      view.setFlowMode(false);
      flow.dispose();
      flowRef.current = null;
    };
  }, [view, ex, layer]);
  const sizes = useMemo(() => modelSizes(view.root), [view]);

  if (!ex) {
    return (
      <section className="panel flowbar flowbar-empty">
        <p>이 모델에는 흐름 예시가 없습니다. 스펙의 examples에 예시를 넣으면 재생할 수 있습니다.</p>
      </section>
    );
  }

  const start = (t: number) => {
    const flow = flowRef.current;
    if (!flow) return;
    tRef.current = t;
    view.setFlowMode(true);
    setState(flow.stateAt(t));
  };
  const toggle = () => {
    const flow = flowRef.current;
    if (!flow) return;
    if (state === null || tRef.current >= flow.total) {
      start(0);
      setPlaying(true);
    } else setPlaying(!playing);
  };
  const stop = () => {
    setPlaying(false);
    setState(null);
    tRef.current = 0;
    flowRef.current?.hide();
    view.setFlowMode(false);
    if (scrubRef.current) scrubRef.current.value = '0';
  };

  const steps = ex.output.steps;
  const revealed = state?.revealed ?? 0;
  const stage = state && state.stage >= 0 ? view.stages[state.stage] : null;
  const shownStep = revealed > 0 ? steps[revealed - 1] : null;
  // 확률 단계에 들어서면 이번 통과의 후보를 보여준다
  const probStep = steps[Math.min(state?.pass ?? 0, steps.length - 1)];
  const maxP = Math.max(...probStep.candidates.map((c) => c[1]));
  const isGen = ex.output.kind === 'generate';
  const value = state && flowRef.current ? flowRef.current.valueAt(tRef.current) : null;
  // 갈래마다 지나가는 줄기가 다르므로, 지금 단계의 줄기를 보여준다
  const units =
    state && flowRef.current
      ? flowRef.current.unitsAt(tRef.current, revealed)
      : { tokens: [...ex.input.units, ...(isGen && !ex.streams ? steps.slice(0, revealed).map((x) => x.pick) : [])], n0: ex.input.units.length, lane: '' };
  const here = stageDim(view, state ? Math.max(0, state.stage) : 0) ?? sizes.dim;
  const formula = stage && state?.phase === 'travel' ? stageFormula(stage) : '';

  return (
    <section className="panel flowbar" aria-label="입력이 지나가는 과정">
      <div className="flow-controls">
        <button type="button" className="play" onClick={toggle} aria-label={playing ? '일시정지' : '재생'}>
          {playing ? '❚❚' : '▶'}
        </button>
        <input
          id="flow-scrub"
          ref={scrubRef}
          className="scrub"
          type="range"
          min={0}
          max={1000}
          defaultValue={0}
          aria-label="재생 위치"
          onChange={(e) => {
            const flow = flowRef.current;
            if (!flow) return;
            setPlaying(false);
            start((Number(e.target.value) / 1000) * flow.total);
          }}
        />
        <button type="button" className="btn btn-quiet btn-small" onClick={() => setSpeed(speed === 1 ? 2 : speed === 2 ? 0.5 : 1)}>
          {speed}×
        </button>
        <button type="button" className="btn btn-quiet btn-small" onClick={stop} disabled={state === null}>
          끝내기
        </button>
        {examples.length > 1 && (
          <select id="flow-example" value={idx} onChange={(e) => setIdx(Number(e.target.value))} aria-label="예시 고르기">
            {examples.map((e, i) => (
              <option key={e.id} value={i}>
                {e.title}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="flow-body">
        <div className="flow-io">
          <p className="flow-label">
            입력 <span className="tag">예시 · 실제 추론 아님</span>
          </p>
          {ex.input.kind === 'image' && <p className="flow-text">{ex.input.text}</p>}
          <div className="tokens">
            {units.tokens.map((u, i) => (
              <span key={i} className={i < units.n0 ? 'token' : 'token token-new'}>
                <i style={{ background: i < units.n0 ? UNIT_COLORS[i % UNIT_COLORS.length] : PICK_COLOR }} />
                {showToken(u)}
              </span>
            ))}
          </div>
          <p className="flow-caption" aria-live="polite">
            {state === null ? (
              <>▶ 를 누르면 예시 입력이 왼쪽에서 오른쪽으로 층을 지나가는 모습을 볼 수 있습니다.</>
            ) : state.phase === 'done' ? (
              <>
                <b>끝</b>
                {isGen ? '고른 토큰을 입력 뒤에 붙이고 처음부터 다시 통과시키는 일을 반복해 문장을 만듭니다.' : '맨 끝에서 확률이 가장 높은 항목이 결과가 됩니다.'}
              </>
            ) : state.phase === 'reveal' ? (
              <>
                <b>{isGen && steps.length > 1 ? `${state.pass + 1}번째 통과 · ` : ''}결과 읽기</b>
                {REVEAL_TEXT[ex.output.kind]}
              </>
            ) : stage ? (
              <>
                <b>
                  {isGen && steps.length > 1 ? `${state.pass + 1}번째 통과 · ` : ''}
                  {stage.label}
                  {state.reading >= 0 ? ` · ${state.reading + 1}번째 토큰을 읽는 중` : ''}
                </b>
                {stageCaption(stage, ex)}
                {formula && <code className="formula">{formula}</code>}
              </>
            ) : (
              <>
                <b>입력</b>
                {ex.input.kind === 'text' ? '문장이 왼쪽에서 들어갑니다.' : '이미지가 왼쪽에서 들어갑니다.'}
              </>
            )}
          </p>
        </div>

        <div className="flow-out">
          {value && value.kind !== 'probs' ? (
            <ValueView value={value} sizes={{ ...sizes, dim: here }} />
          ) : (
            <p className="flow-label">
              {state ? '지금 값 · 확률 · ' : ''}
              {OUTPUT_TITLE[ex.output.kind]}
            </p>
          )}
          {value && value.kind !== 'probs' ? null : state ? (
            <ul className="cands">
              {probStep.candidates.slice(0, 5).map(([label, p]) => (
                <li key={label} className={revealed > (state?.pass ?? 0) && label === probStep.pick ? 'is-pick' : ''}>
                  <span className="cand-label">{showToken(label)}</span>
                  <span className="cand-bar">
                    <i style={{ width: `${(p / maxP) * 100}%` }} />
                  </span>
                  <span className="cand-p">{Math.round(p * 100)}%</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="flow-wait">재생하면 여기에 그 순간의 값이 숫자로 나옵니다.</p>
          )}
        </div>
      </div>
    </section>
  );
}

/* ───────── 스펙 보기 ───────── */

function SpecDialog({ model, onClose }: { model: ModelSpec; onClose: () => void }) {
  const text = useMemo(() => JSON.stringify(model, null, 2), [model]);
  const pre = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const on = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [onClose]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      const r = document.createRange();
      r.selectNodeContents(pre.current!);
      const s = getSelection();
      s?.removeAllRanges();
      s?.addRange(r);
    }
  };
  return (
    <div className="scrim" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="spec-title">
        <header>
          <h2 id="spec-title">{model.name} 스펙</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="닫기">
            ✕
          </button>
        </header>
        <p className="dialog-note">이 화면은 아래 JSON 하나로 그려집니다. 복사해서 고치면 새 모델을 만들 수 있습니다.</p>
        <pre ref={pre} className="spec-pre" tabIndex={0}>
          {text}
        </pre>
        <footer>
          <span className="muted">{copied ? '복사했습니다' : ''}</span>
          <button type="button" className="btn btn-primary" onClick={copy}>
            복사
          </button>
        </footer>
      </div>
    </div>
  );
}
