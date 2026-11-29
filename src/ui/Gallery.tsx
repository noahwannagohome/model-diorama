import { useEffect, useRef } from 'react';
import type { Entry } from '../spec/load';
import { MiniGallery } from '../three/Mini';
import { TECH_COUNT, Techniques } from './Techniques';

interface Props {
  tab: 'models' | 'tech';
  entries: Entry[];
  onImport: () => void;
  onRemove: (id: string) => void;
}

export function Gallery({ tab, entries, onImport, onRemove }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRefs = useRef(new Map<string, HTMLElement>());
  const valid = entries.filter((e) => e.model);
  const broken = entries.filter((e) => !e.model);

  useEffect(() => {
    if (!canvasRef.current || tab !== 'models') return;
    let mini: MiniGallery;
    try {
      mini = new MiniGallery(canvasRef.current);
    } catch {
      return;
    }
    mini.setItems(
      valid.flatMap((e) => {
        const el = stageRefs.current.get(e.id);
        return el ? [{ el, model: e.model! }] : [];
      }),
    );
    return () => mini.dispose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valid.map((e) => e.id).join('|'), tab]);

  return (
    <div className="gallery">
      {/* 탭을 떠나면 3D 컨텍스트를 버리므로, 돌아올 때는 캔버스를 새로 만든다 (재사용하면 빈 화면이 된다) */}
      {tab === 'models' && <canvas ref={canvasRef} className="gallery-canvas" aria-hidden="true" />}
      <div className="gallery-scroll">
        <header className="gallery-head">
          <div>
            <h1>모델 아틀라스</h1>
            <p>신경망 모델의 구조와, 모델을 돌리는 데 쓰이는 기술을 그림으로 살펴봅니다.</p>
          </div>
          {tab === 'models' && (
            <button type="button" className="btn" onClick={onImport}>
              스펙으로 모델 추가
            </button>
          )}
        </header>

        <nav className="tabs" aria-label="보기 선택">
          <a href="#" className={tab === 'models' ? 'is-on' : ''} aria-current={tab === 'models' ? 'page' : undefined}>
            모델 구조 <span>{valid.length}</span>
          </a>
          <a href="#tech" className={tab === 'tech' ? 'is-on' : ''} aria-current={tab === 'tech' ? 'page' : undefined}>
            세부 기술 <span>{TECH_COUNT}</span>
          </a>
        </nav>

        {tab === 'tech' && <Techniques />}

        {tab === 'models' && (
        <ul className="cards">
          {valid.map((e) => {
            const m = e.model!;
            return (
              <li key={e.id} className="card">
                <a href={`#${m.id}`} className="card-link" aria-label={`${m.name} 열기`}>
                  <div
                    className="card-stage"
                    ref={(el) => {
                      if (el) stageRefs.current.set(e.id, el);
                      else stageRefs.current.delete(e.id);
                    }}
                  />
                  <div className="card-text">
                    <h2>{m.name}</h2>
                    <p className="card-family">{m.family ?? '모델'}</p>
                    <dl className="card-meta">
                      {m.params && (
                        <div>
                          <dt>파라미터</dt>
                          <dd>{m.params}</dd>
                        </div>
                      )}
                      {m.year && (
                        <div>
                          <dt>발표</dt>
                          <dd>{m.year}</dd>
                        </div>
                      )}
                      {m.org && (
                        <div>
                          <dt>만든 곳</dt>
                          <dd>{m.org}</dd>
                        </div>
                      )}
                    </dl>
                  </div>
                </a>
                {e.mine && (
                  <button type="button" className="card-remove" onClick={() => onRemove(e.id)}>
                    내 모델 삭제
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        )}

        {tab === 'models' && broken.length > 0 && (
          <section className="broken">
            <h3>양식 오류로 표시하지 못한 스펙</h3>
            {broken.map((e) => (
              <div key={e.id} className="broken-item">
                <strong>{e.file}</strong>
                <ul>
                  {e.errors!.map((msg, i) => (
                    <li key={i}>{msg}</li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
