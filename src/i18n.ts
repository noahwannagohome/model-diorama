/**
 * 화면 언어 (한국어 / 영어).
 *
 * 언어는 페이지를 여는 순간 한 번 정해지고, 바꿀 때는 페이지를 다시 연다.
 * 그래서 모듈 맨 위의 상수에서도 `L()`을 바로 쓸 수 있고, three.js 쪽 글씨도 따로 갱신할 필요가 없다.
 *
 * 정하는 순서: 배포 페이지의 `data-diorama-lang` → 주소의 `?lang=` → 저장한 선택 → 브라우저 언어.
 */
export type Lang = 'ko' | 'en';

const KEY = 'model-diorama:lang';
const isLang = (v: unknown): v is Lang => v === 'ko' || v === 'en';

function readStored(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function detect(): Lang {
  const fixed = document.documentElement.dataset.dioramaLang;
  if (isLang(fixed)) return fixed;
  const q = new URLSearchParams(location.search).get('lang');
  if (isLang(q)) return q;
  const stored = readStored();
  if (isLang(stored)) return stored;
  const nav = (navigator.languages?.[0] ?? navigator.language ?? 'ko').toLowerCase();
  return nav.startsWith('ko') ? 'ko' : 'en';
}

export const lang: Lang = detect();
document.documentElement.lang = lang;

/** 한국어와 영어 문구 중 현재 언어의 것을 고른다. */
export const L = (ko: string, en: string): string => (lang === 'en' ? en : ko);

/** 숫자를 현재 언어 방식으로 쓴다 (예: 1,234) */
export const fmtNum = (n: number) => n.toLocaleString(lang === 'en' ? 'en-US' : 'ko-KR');

/**
 * 언어를 바꾼다. 배포 페이지는 다른 언어의 같은 페이지로 옮기고,
 * 그 밖(개발 서버, Artifact)은 선택을 저장하고 다시 연다.
 */
export function switchLang(next: Lang) {
  if (next === lang) return;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* 저장이 막혀 있으면 주소의 ?lang= 로만 유지된다 */
  }
  const { dioramaLang, dioramaRoot, dioramaRoute } = document.documentElement.dataset;
  if (dioramaLang && dioramaRoot !== undefined) {
    // dioramaRoot: 이 페이지에서 사이트 맨 위(한국어 첫 화면)까지의 상대 경로
    const route = decodeURIComponent(location.hash.slice(1)) || dioramaRoute || '';
    const path = route === 'tech' ? 'tech/' : route ? 'models/' + encodeURIComponent(route) + '/' : '';
    location.assign(dioramaRoot + (next === 'en' ? 'en/' : '') + path);
    return;
  }
  const url = new URL(location.href);
  url.searchParams.set('lang', next);
  location.assign(url.href);
}

/* ───── 모델 스펙의 영어 덧씌우기 ───── */

type Json = unknown;
const isObj = (v: Json): v is Record<string, Json> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * 원본 스펙 위에 번역 파일(`src/models/en/*.json`)을 덧씌운다.
 * - 객체: 키마다 재귀로 덧씌운다.
 * - `id`가 있는 객체의 배열(노드, 갈래, 예시): 같은 id끼리 덧씌운다. 번역에 없는 항목은 원본 그대로.
 * - 그 밖의 객체 배열(links, steps): 같은 순번끼리 덧씌운다.
 * - 값의 배열(units, candidates)과 글자·숫자: 번역 쪽 값으로 바꾼다.
 */
export function overlay(base: Json, over: Json): Json {
  if (over === undefined) return base;
  if (isObj(base) && isObj(over)) {
    const out: Record<string, Json> = { ...base };
    for (const [k, v] of Object.entries(over)) out[k] = overlay(base[k], v);
    return out;
  }
  if (Array.isArray(base) && Array.isArray(over)) {
    const objs = base.every(isObj) && over.every(isObj) && base.length > 0;
    if (!objs) return over;
    const byId = over.every((o) => typeof (o as Record<string, Json>).id === 'string');
    if (byId) {
      const map = new Map(over.map((o) => [(o as Record<string, Json>).id, o]));
      return base.map((b) => overlay(b, map.get((b as Record<string, Json>).id)));
    }
    return base.map((b, i) => overlay(b, over[i]));
  }
  return over;
}
