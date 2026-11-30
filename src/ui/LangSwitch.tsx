import { L, lang, switchLang, type Lang } from '../i18n';

const OPTIONS: { id: Lang; label: string; title: string }[] = [
  { id: 'ko', label: '한국어', title: '한국어로 보기' },
  { id: 'en', label: 'EN', title: 'View in English' },
];

/** 한국어 / 영어 전환. 누르면 그 언어로 페이지를 다시 연다. */
export function LangSwitch() {
  return (
    <div className="lang-switch" role="group" aria-label={L('언어', 'Language')}>
      {OPTIONS.map((o) => (
        <button
          key={o.id}
          type="button"
          lang={o.id}
          title={o.title}
          className={lang === o.id ? 'is-on' : ''}
          aria-pressed={lang === o.id}
          onClick={() => switchLang(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
