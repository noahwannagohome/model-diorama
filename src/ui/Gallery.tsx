import { routeHref } from './routes';
import { useEffect, useRef, useState } from 'react';
import type { Entry } from '../spec/load';
import { MiniGallery } from '../three/Mini';
import { TECH_COUNT, Techniques } from './Techniques';
import { L } from '../i18n';
import { LangSwitch } from './LangSwitch';

interface Props {
  tab: 'models' | 'tech';
  entries: Entry[];
  onImport: () => void;
  onRemove: (id: string) => void;
}

/** 발표 연도로 나누는 시기 */
const ERAS = [
  { until: 2011, title: L('기초를 놓은 모델', 'Foundations'), span: L('2011년까지', 'Up to 2011') },
  { until: 2016, title: L('딥러닝의 부상', 'The rise of deep learning'), span: '2012–2016' },
  { until: 2021, title: L('트랜스포머의 시대', 'The Transformer era'), span: '2017–2021' },
  { until: Infinity, title: L('대형 모델', 'Large models'), span: L('2022년부터', '2022 onward') },
];

export function Gallery({ tab, entries, onImport, onRemove }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRefs = useRef(new Map<string, HTMLElement>());
  const [group, setGroup] = useState<string | null>(null);
  const all = entries.filter((e) => e.model);
  const broken = entries.filter((e) => !e.model);
  const groups = [...new Set(all.map((e) => e.model!.group).filter((g): g is string => !!g))];
  const valid = all.filter((e) => !group || e.model!.group === group);
  const byYear = [...valid].sort((a, b) => (a.model!.year ?? 9999) - (b.model!.year ?? 9999));
  const sections = [
    ...ERAS.map((era, i) => ({
      title: era.title,
      span: era.span,
      items: byYear.filter((e) => {
        if (e.mine) return false;
        const y = e.model!.year ?? Infinity;
        return y <= era.until && y > (i ? ERAS[i - 1].until : -Infinity);
      }),
    })),
    { title: L('내가 추가한 모델', 'My models'), span: L('이 브라우저에만 저장됨', 'Saved in this browser only'), items: byYear.filter((e) => e.mine) },
  ].filter((sec) => sec.items.length);

  // 미리보기 장치는 캔버스 하나에 한 번만 만든다. 정리하면 그 캔버스의 3D 컨텍스트가 버려져
  // 다시 쓸 수 없으므로, 보여줄 모델이 바뀔 때는 목록만 바꾼다.
  const miniRef = useRef<MiniGallery | null>(null);
  useEffect(() => {
    if (!canvasRef.current || tab !== 'models') return;
    let mini: MiniGallery;
    try {
      mini = new MiniGallery(canvasRef.current);
    } catch {
      return;
    }
    miniRef.current = mini;
    return () => {
      miniRef.current = null;
      mini.dispose();
    };
  }, [tab]);

  const shownIds = valid.map((e) => e.id).join('|');
  useEffect(() => {
    miniRef.current?.setItems(
      valid.flatMap((e) => {
        const el = stageRefs.current.get(e.id);
        return el ? [{ el, model: e.model! }] : [];
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownIds, tab]);

  return (
    <div className="gallery">
      {/* 탭을 떠나면 3D 컨텍스트를 버리므로, 돌아올 때는 캔버스를 새로 만든다 (재사용하면 빈 화면이 된다) */}
      {tab === 'models' && <canvas ref={canvasRef} className="gallery-canvas" aria-hidden="true" />}
      <div className="gallery-scroll">
        <header className="gallery-head">
          <div>
            <h1>{L('모델 디오라마', 'Model Diorama')}</h1>
            <p>{L('신경망 모델의 구조와, 모델을 돌리는 데 쓰이는 기술을 그림으로 살펴봅니다.', 'Explore how neural network models are built, and the techniques used to run them, through pictures.')}</p>
          </div>
          <div className="gallery-actions">
            <LangSwitch />
            {tab === 'models' && (
              <button type="button" className="btn" onClick={onImport}>
                {L('스펙으로 모델 추가', 'Add model from spec')}
              </button>
            )}
          </div>
        </header>

        <nav className="tabs" aria-label={L('보기 선택', 'Choose view')}>
          <a href={routeHref()} className={tab === 'models' ? 'is-on' : ''} aria-current={tab === 'models' ? 'page' : undefined}>
            {L('모델 구조', 'Models')} <span>{all.length}</span>
          </a>
          <a href={routeHref('tech')} className={tab === 'tech' ? 'is-on' : ''} aria-current={tab === 'tech' ? 'page' : undefined}>
            {L('세부 기술', 'Techniques')} <span>{TECH_COUNT}</span>
          </a>
        </nav>

        {tab === 'tech' && <Techniques />}

        {tab === 'models' && (
          <>
            {groups.length > 1 && (
              <div className="tech-filter model-filter" role="group" aria-label={L('묶음 고르기', 'Filter by group')}>
                <button type="button" className={group === null ? 'is-on' : ''} aria-pressed={group === null} onClick={() => setGroup(null)}>
                  {L('전체', 'All')} <span>{all.length}</span>
                </button>
                {groups.map((g) => (
                  <button key={g} type="button" className={group === g ? 'is-on' : ''} aria-pressed={group === g} onClick={() => setGroup(group === g ? null : g)}>
                    {g} <span>{all.filter((e) => e.model!.group === g).length}</span>
                  </button>
                ))}
              </div>
            )}
            {sections.map((sec) => (
              <section key={sec.title} className="era">
                <header>
                  <h2>{sec.title}</h2>
                  <p>{sec.span}</p>
                </header>
                <ul className="cards">
                  {sec.items.map((e) => {
            const m = e.model!;
            return (
              <li key={e.id} className="card">
                <a href={routeHref(m.id, e.mine)} className="card-link" aria-label={L(`${m.name} 열기`, `Open ${m.name}`)}>
                  <div
                    className="card-stage"
                    ref={(el) => {
                      if (el) stageRefs.current.set(e.id, el);
                      else stageRefs.current.delete(e.id);
                    }}
                  />
                  <div className="card-text">
                    <h3>{m.name}</h3>
                    <p className="card-family">{m.family ?? L('모델', 'Model')}</p>
                    <dl className="card-meta">
                      {m.params && (
                        <div>
                          <dt>{L('파라미터', 'Params')}</dt>
                          <dd>{m.params}</dd>
                        </div>
                      )}
                      {m.year && (
                        <div>
                          <dt>{L('발표', 'Year')}</dt>
                          <dd>{m.year}</dd>
                        </div>
                      )}
                      {m.org && (
                        <div>
                          <dt>{L('만든 곳', 'By')}</dt>
                          <dd>{m.org}</dd>
                        </div>
                      )}
                    </dl>
                  </div>
                </a>
                {e.mine && (
                  <button type="button" className="card-remove" onClick={() => onRemove(e.id)}>
                    {L('내 모델 삭제', 'Delete my model')}
                  </button>
                )}
              </li>
            );
                  })}
                </ul>
              </section>
            ))}
          </>
        )}

        {tab === 'models' && broken.length > 0 && (
          <section className="broken">
            <h3>{L('양식 오류로 표시하지 못한 스펙', 'Specs not shown due to format errors')}</h3>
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
