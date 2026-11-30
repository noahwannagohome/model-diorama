import { useEffect, useMemo, useRef, useState } from 'react';
import { parseModelText, type ModelSpec } from '../spec/schema';
import { L, lang } from '../i18n';

const TEMPLATE = `{
  "id": "my-model",
  "name": "내 모델",
  "family": "디코더 트랜스포머",
  "params": "10M",
  "summary": "모델을 한두 문장으로 소개합니다.",
  "graph": [
    { "id": "tok", "type": "tokenizer", "vocab": 8000 },
    { "id": "emb", "type": "embedding", "vocab": 8000, "dim": 256 },
    { "id": "pos", "type": "positional", "maxLen": 512, "dim": 256 },
    { "id": "blocks", "type": "repeat", "count": 4, "label": "블록", "body": [
      { "id": "res1", "type": "residual", "body": [
        { "id": "ln1", "type": "norm", "variant": "LayerNorm", "dim": 256 },
        { "id": "attn", "type": "attention", "heads": 4, "dim": 256, "mask": "causal" }
      ]},
      { "id": "res2", "type": "residual", "body": [
        { "id": "ln2", "type": "norm", "variant": "LayerNorm", "dim": 256 },
        { "id": "mlp", "type": "mlp", "dim": 256, "hidden": 1024 }
      ]}
    ]},
    { "id": "out", "type": "unembed", "dim": 256, "vocab": 8000 },
    { "id": "softmax", "type": "softmax" }
  ],
  "examples": [
    {
      "id": "hello",
      "title": "인사 이어 쓰기",
      "input": { "kind": "text", "text": "안녕하세요, 저는", "units": ["안녕", "하세요", ",", " 저는"] },
      "output": { "kind": "generate", "steps": [
        { "pick": " 학생", "candidates": [[" 학생", 0.4], [" 개발자", 0.3], [" 선생님", 0.1]] },
        { "pick": "입니다", "candidates": [["입니다", 0.8], ["이에요", 0.1]] }
      ]}
    }
  ]
}`;

const TEMPLATE_EN = `{
  "id": "my-model",
  "name": "My model",
  "family": "Decoder transformer",
  "params": "10M",
  "summary": "Introduce the model in a sentence or two.",
  "graph": [
    { "id": "tok", "type": "tokenizer", "vocab": 8000 },
    { "id": "emb", "type": "embedding", "vocab": 8000, "dim": 256 },
    { "id": "pos", "type": "positional", "maxLen": 512, "dim": 256 },
    { "id": "blocks", "type": "repeat", "count": 4, "label": "Block", "body": [
      { "id": "res1", "type": "residual", "body": [
        { "id": "ln1", "type": "norm", "variant": "LayerNorm", "dim": 256 },
        { "id": "attn", "type": "attention", "heads": 4, "dim": 256, "mask": "causal" }
      ]},
      { "id": "res2", "type": "residual", "body": [
        { "id": "ln2", "type": "norm", "variant": "LayerNorm", "dim": 256 },
        { "id": "mlp", "type": "mlp", "dim": 256, "hidden": 1024 }
      ]}
    ]},
    { "id": "out", "type": "unembed", "dim": 256, "vocab": 8000 },
    { "id": "softmax", "type": "softmax" }
  ],
  "examples": [
    {
      "id": "hello",
      "title": "Continue a greeting",
      "input": { "kind": "text", "text": "Hello, I am a", "units": ["Hello", ",", " I", " am", " a"] },
      "output": { "kind": "generate", "steps": [
        { "pick": " student", "candidates": [[" student", 0.4], [" developer", 0.3], [" teacher", 0.1]] },
        { "pick": ".", "candidates": [[".", 0.8], [" at", 0.1]] }
      ]}
    }
  ]
}`;

interface Props {
  onClose: () => void;
  onAdd: (model: ModelSpec) => void;
}

export function ImportDialog({ onClose, onAdd }: Props) {
  const [text, setText] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);
  const result = useMemo(() => (text.trim() ? parseModelText(text) : null), [text]);

  useEffect(() => {
    ref.current?.focus();
    const on = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [onClose]);

  return (
    <div className="scrim" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="import-title">
        <header>
          <h2 id="import-title">{L('스펙으로 모델 추가', 'Add model from spec')}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={L('닫기', 'Close')}>
            ✕
          </button>
        </header>
        <p className="dialog-note">
          {L('모델 스펙(JSON)을 붙여 넣으면 바로 입체로 볼 수 있습니다. 추가한 모델은 이 브라우저에만 저장됩니다.', 'Paste a model spec (JSON) to see it in 3D right away. Added models are saved in this browser only.')}
        </p>
        <textarea
          id="import-json"
          ref={ref}
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          placeholder={L('여기에 JSON을 붙여 넣으세요', 'Paste JSON here')}
        />
        <div className="dialog-status" aria-live="polite">
          {result === null && <span className="muted">{L('아직 입력이 없습니다.', 'Nothing entered yet.')}</span>}
          {result?.ok && (
            <span className="ok">
              {L(`양식이 맞습니다: ${result.model.name} · 최상위 노드 ${result.model.graph.length}개`, `Valid spec: ${result.model.name} · ${result.model.graph.length} top-level nodes`)}
            </span>
          )}
          {result && !result.ok && (
            <ul className="errors">
              {result.errors.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          )}
        </div>
        <footer>
          <button type="button" className="btn btn-quiet" onClick={() => setText(lang === 'en' ? TEMPLATE_EN : TEMPLATE)}>
            {L('예시 양식 채우기', 'Fill in example spec')}
          </button>
          <button type="button" className="btn btn-primary" disabled={!result?.ok} onClick={() => result?.ok && onAdd(result.model)}>
            {L('추가하고 열기', 'Add and open')}
          </button>
        </footer>
      </div>
    </div>
  );
}
