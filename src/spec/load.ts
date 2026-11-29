import { parseModel, type ModelSpec } from './schema';

export interface Entry {
  id: string;
  model?: ModelSpec;
  errors?: string[];
  file?: string;
  mine?: boolean;
}

const KEY = 'model-atlas:my-models';

/** src/models 폴더의 JSON을 모두 읽어 검증한다. 파일을 넣기만 하면 갤러리에 나타난다. */
export function loadBuiltins(): Entry[] {
  const files = import.meta.glob('../models/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;
  return Object.entries(files)
    .map(([path, raw]): Entry => {
      const file = path.split('/').pop()!;
      const r = parseModel(raw);
      return r.ok ? { id: r.model.id, model: r.model, file } : { id: file, errors: r.errors, file };
    })
    .sort((a, b) => (a.model?.year ?? 9999) - (b.model?.year ?? 9999));
}

export function loadMine(): Entry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown[];
    return raw.flatMap((r): Entry[] => {
      const p = parseModel(r);
      return p.ok ? [{ id: p.model.id, model: p.model, mine: true }] : [];
    });
  } catch {
    return [];
  }
}

export function saveMine(models: ModelSpec[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(models));
  } catch {
    /* 저장이 막힌 환경에서는 이번 방문 동안만 유지된다 */
  }
}
