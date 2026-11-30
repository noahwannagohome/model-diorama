# 모델 디오라마 · Model Diorama

[모델 디오라마 열기 · Open Model Diorama](https://modeldiorama.vercel.app/) · [English version](https://modeldiorama.vercel.app/en/)

**한국어** · [English](#english)

신경망 모델의 구조를 3D·2D로 살펴보고, 모델을 돌리는 데 쓰이는 기술 용어를 그림으로 정리한 웹앱입니다.
서버 없이 정적 파일로만 동작합니다 (Vite + React + TypeScript + three.js).

- **모델 구조 탭**: 모델을 고르면 층을 판으로 늘어놓은 구조도가 나옵니다. 확대하면 안쪽이 열리고, 예시 입력이 층을 지나 결과가 나오는 과정을 재생합니다.
- **세부 기술 탭**: 구조·양자화·병렬 처리·서빙·지표·생성 설정 용어를 각각 움직이는 그림으로 보여줍니다.
- **한국어 / 영어**: 화면 오른쪽 위의 `한국어 | EN` 버튼으로 언어를 바꿉니다. 배포 사이트에서는 영어 페이지가 `en/` 아래에 따로 있습니다.

화면에 나오는 벡터 숫자, 행렬 무늬, 후보 확률은 모두 화면용 예시입니다. 실제 추론은 하지 않습니다.

<a id="english"></a>

**English** · [한국어](#모델-디오라마--model-diorama)

Model Diorama is a web app for exploring neural network architectures in 3D and 2D, with animated illustrations of the techniques used to run them.
It is fully static, with no server (Vite + React + TypeScript + three.js).

- **Models tab**: pick a model to see its layers laid out as slabs. Zoom in to open up a block, and play back an example input flowing through the layers to an output.
- **Techniques tab**: animated diagrams of terms from architecture, quantization, parallelism, serving, metrics and generation settings.
- **Korean / English**: switch languages with the `한국어 | EN` toggle at the top right. On the deployed site, English pages live under `en/`.

The vectors, matrix patterns and candidate probabilities on screen are illustrative examples only. No real inference is run.

## 명령 · Commands

```bash
npm install
```

```bash
npm run dev
```

```bash
npm run typecheck
```

```bash
npm run build
```

빌드 시 `scripts/build-search-pages.mjs`가 기본 모델별 HTML, 세부 기술 페이지를 한국어(사이트 맨 위)와 영어(`en/`)로 각각 만들고, 사이트맵과 robots.txt를 생성합니다.
`main` 브랜치에 올리면 Vercel이 자동으로 빌드해 운영 사이트에 배포합니다.

On build, `scripts/build-search-pages.mjs` generates a static page for each built-in model and the techniques page in Korean (site root) and English (`en/`), plus a sitemap and robots.txt.
Pushing to `main` makes Vercel build and deploy the production site automatically.

## 언어 · Languages

- 화면 문구는 `src/i18n.ts`의 `L('한국어', 'English')`로 씁니다. 언어는 페이지를 열 때 한 번 정해집니다(배포 페이지의 언어 → 주소의 `?lang=ko|en` → 저장한 선택 → 브라우저 언어). 바꾸면 페이지를 다시 엽니다.
- 모델 스펙의 영어는 `src/models/en/같은이름.json`에 번역할 글자만 적은 덧씌우기 파일로 둡니다. 노드·갈래·예시는 `id`로, `links`·`steps`는 순번으로 맞춰 덮고, `units`·`candidates` 같은 값 배열은 통째로 바꿉니다(`overlay`). 파일이 없으면 영어 화면에도 원문이 나옵니다.

- UI strings are written as `L('한국어', 'English')` from `src/i18n.ts`. The language is fixed once per page load (deployed page's language → `?lang=ko|en` in the URL → saved choice → browser language); switching reloads the page.
- English text for model specs lives in overlay files at `src/models/en/<same-name>.json`, containing only the translated strings. Nodes, branches and examples are matched by `id`, `links` and `steps` by index, and value arrays such as `units` and `candidates` are replaced whole (see `overlay`). Without an overlay, the English UI shows the original text.

> 아래 개발 안내는 한국어로 되어 있습니다. · The developer reference below is in Korean.

## 작업별로 볼 파일

고칠 내용에 해당하는 줄의 파일만 열면 됩니다. 큰 파일은 전체를 읽지 말고 함수 이름으로 찾아 그 부분만 읽으세요.

| 하려는 일 | 볼 파일 | 찾을 이름 |
|---|---|---|
| 모델 추가·수정 | `src/models/*.json` | 아래 "스펙 양식" |
| 스펙에 새 필드 추가 | `src/spec/schema.ts` | `NodeSpec`, `nodeSchema` |
| 레이어 종류·색·설명·두께·수식 | `src/spec/registry.ts` | `LAYER_TYPES`, `SYSTEMS`, `OPS`, `dimsOf`, `ownParams` |
| 판의 배치·간격·크기 | `src/layout/layout.ts` | `buildTree`, `computeLayout`, 상수 `H0 D0 GAP PAD` |
| 판의 모양·행렬 무늬·앞면 글씨 | `src/three/slabs.ts` | `buildSlab`, `faceTexture` |
| 카메라·펼치기·이름표·2D 보기 | `src/three/ModelView.ts` | `setFocus`, `autoFocus`, `flyToBox`, `updateLabels`, `setFlat` |
| 잔차·순환 화살표 | `src/three/ModelView.ts` | `updateLinks` |
| 갈래 배치, 멀리 잇는 화살표 | `src/layout/layout.ts`, `src/three/ModelView.ts` | `place`의 `parallel` 분기, `updateModelLinks`, `updateLaneSpines` |
| 재생(속도·줄기·숫자·이름표) | `src/three/Flow.ts` | 생성자의 `durs`/`lead`, `render`, `valueAt`, `makeValues` |
| 재생 패널·설명 패널·상단 바 | `src/ui/Viewer.tsx` | `FlowBar`, `ValueView`, `Inspector` |
| 첫 화면·탭·모델 카드·시기 구역 | `src/ui/Gallery.tsx`, `src/three/Mini.ts` | `Gallery`, `ERAS`, `MiniGallery` |
| 세부 기술 항목·분류 | `src/ui/Techniques.tsx` | `GROUPS`(항목 글), `TAXONOMY`(분류) |
| 세부 기술 그림 | `src/ui/Techniques.tsx`, `src/ui/tech/more.tsx` | 그림 컴포넌트 이름 (`MoE`, `DSA`, …) |
| 그림 공통 도구 | `src/ui/tech/kit.tsx` | `Svg`, `Txt`, `Rect`, `Line`, `Gpu`, `useClock` |
| 스타일 | `src/styles.css` | 구역 주석 (`/* ───── 뷰어 ───── */` 등) |
| 페이지 주소·기존 해시 처리, 내 모델 저장 | `src/ui/routes.ts`, `src/ui/App.tsx`, `src/spec/load.ts` | `readRoute`, `loadMine` |
| 화면 언어(한국어/영어)·언어 전환 버튼 | `src/i18n.ts`, `src/ui/LangSwitch.tsx` | `L`, `switchLang`, `overlay` |
| 모델 스펙의 영어 번역 | `src/models/en/*.json` | 위 "언어 · Languages" |

## 코드 지도

```
src/
  main.tsx              진입점
  i18n.ts               화면 언어 고르기, L('한국어', 'English'), 스펙 번역 덧씌우기(overlay)
  styles.css            전체 스타일 (1,300줄. 구역 주석으로 나뉨)
  models/*.json         모델 스펙. 파일을 넣으면 갤러리에 자동으로 뜸
  models/en/*.json      모델 스펙의 영어 번역 (번역할 글자만)
  spec/
    schema.ts           스펙 양식(zod) 검증과 타입
    registry.ts         레이어 종류 목록: 이름, 계통(색), 두께, 설명, 기본 내부 구조, 수식
    load.ts             모델 파일 읽기, 브라우저에 저장한 "내 모델"
  layout/
    layout.ts           스펙 → 트리(TNode) → 배치(Box)
  three/
    slabs.ts            판 하나의 3D 물체와 면 그림
    ModelView.ts        뷰어 본체 (900줄): 장면, 카메라, 펼치기, 이름표, 화살표
    Flow.ts             재생 (600줄): 시간 t → 장면
    Mini.ts             갤러리 카드의 미니어처
  ui/
    App.tsx             페이지 주소에 따라 화면 고르기
    routes.ts           배포 페이지 경로와 해시 주소 처리
    Gallery.tsx         첫 화면과 탭
    Viewer.tsx          모델 화면의 패널들 (650줄)
    ImportDialog.tsx    스펙 붙여 넣기
    LangSwitch.tsx      한국어 / EN 전환 버튼
    Techniques.tsx      세부 기술 탭: 그림 20개 + 항목 글 + 분류 (950줄)
    tech/kit.tsx        세부 기술 그림의 공통 도구
    tech/more.tsx       세부 기술 그림 30개 (850줄)
scripts/make-artifact.mjs   claude.ai Artifact 게시용 조각 페이지 만들기 (`npm run artifact`)
```

## 알아야 할 구조

**좌표.** 데이터는 왼쪽에서 오른쪽(+X)으로 흐릅니다. 판은 X로 얇고(두께), Y로 서 있고(H), Z로 깊습니다(D). 배치에서 `u`는 X 위치, `len`은 X 길이입니다.

**트리 노드(`TNode.kind`).**
- `leaf`: 더 펼칠 것이 없는 층
- `container`: 펼치면 안쪽이 보이는 것 (블록, 어텐션, MLP 등)
- `transparent`: 자기 모양 없이 자식만 늘어놓는 구조 노드 (`repeat`, `residual`, `loop`, 루트)

**펼치기.** `ModelView.expanded`에 든 container만 열립니다. 열린 container는 껍데기(`shell`), 나머지는 판(`slab`)으로 그립니다. `setFocus(node)`가 그 노드와 조상을 열고, `autoFocus`가 확대 정도를 보고 저절로 열고 닫습니다. 배치가 바뀌면 `relayout`이 목표 위치만 바꾸고, 매 프레임 `updateVisuals`가 그쪽으로 움직입니다.

**재생.** `Flow`의 장면은 시간 `t`의 순수 함수입니다(`render(t)`). 그래서 재생 막대를 아무 데로 옮겨도 같은 장면이 나옵니다. 단계 목록은 `stagesOf(root)`(아무것도 펼치지 않았을 때 보이는 순서)이고, `loop`는 같은 단계를 여러 번 넣습니다. 표현은 문장 → 토큰 번호 → 벡터 → 점수 → 확률 순으로 바뀌며, 바뀌는 지점은 `iTok`, `iVec`, `iLogit`, `iProb`입니다.

**갈래.** `parallel`의 갈래는 세로로 나뉜 줄(lane)에 놓입니다. 배치의 `Box.v`가 세로 중심이고, 갈래 밖은 0입니다. 재생은 갈래를 차례로 지나가며(위 갈래부터), 갈래가 바뀔 때 줄기가 사라졌다가 새 갈래의 줄기로 나타납니다. `Flow`의 "구간"은 같은 갈래에 속한 연속된 단계들이고, 토큰화·벡터화 지점을 구간마다 따로 가집니다.

**2D 보기.** 카메라를 따로 두지 않고, 화각을 아주 좁혀 정면에서 멀리 보는 방식입니다(`setFlat`). 그래서 나머지 코드는 3D와 같습니다.

**주소.** 운영 사이트에서 기본 모델은 `models/모델id/`, 세부 기술은 `tech/`에 있고, 영어 페이지는 같은 구조로 `en/` 아래에 있습니다. 기존 `#모델id`·`#tech` 링크도 열립니다. 직접 추가한 모델과 단독 Artifact는 해시 주소를 씁니다.

## 스펙 양식

`src/models/`에 JSON 파일을 하나 넣으면 갤러리에 나타납니다. 영어 화면용 번역은 `src/models/en/`에 같은 이름으로 넣습니다(위 "언어 · Languages"). 양식이 틀리면 갤러리 아래에 어디가 틀렸는지 표시됩니다.
화면의 "스펙으로 모델 추가"에 JSON을 붙여 넣어 바로 확인할 수도 있습니다(그 브라우저에만 저장).

```json
{
  "id": "my-model",
  "name": "내 모델",
  "family": "디코더 트랜스포머",
  "group": "트랜스포머",
  "org": "만든 곳",
  "year": 2024,
  "params": "10M",
  "summary": "한두 문장 소개",
  "graph": [],
  "examples": []
}
```

`group`은 갤러리의 묶음 필터에 쓰이고, `year`에 따라 시기별 구역에 놓입니다.

### 노드

`graph`는 입력에서 출력 방향(왼쪽에서 오른쪽)으로 늘어서는 노드 목록입니다.

| 필드 | 설명 |
|---|---|
| `id` | 같은 목록 안에서 겹치지 않는 이름 (영문·숫자·`-`·`_`) |
| `type` | 레이어 종류 또는 구조 종류 |
| `label`, `desc` | 화면에 보일 이름과 설명 (없으면 종류의 기본값) |
| `footprint` | 판 면의 크기 배율. 하위 노드에 상속 (CNN의 해상도 감소 표현용) |
| `thickness` | 판 두께 배율. 하위 노드에 상속 (CNN의 채널 증가 표현용) |
| `detail` | 펼쳤을 때 보일 안쪽 노드 목록. `attention`, `mlp`, `moe`는 없어도 기본 구조가 들어감 |
| `params` | 파라미터 수 직접 지정 (없으면 속성으로 계산) |
| 그 밖 | `heads`, `dim`, `hidden`, `kernel` 등 속성은 그대로 적으면 설명 패널과 판 앞면에 표시 |

구조 종류:

- `repeat`: `count`번 반복. `body`에 반복할 노드, `unit`에 반복 단위 이름.
- `residual`: `body`를 감싸는 잔차 연결. 위로 넘어가는 화살표와 ⊕ 가 자동으로 붙음.
- `loop`: `body`를 같은 가중치로 `count`번 통과. 아래로 되돌아가는 화살표가 붙고, 재생할 때도 그만큼 다시 지나감.
  `"recurrent": true`를 주면 시간 순환(RNN)으로 보고, 한 번 돌 때마다 토큰을 하나씩 더 읽는 모습으로 재생함. `count`는 예시의 토큰 수에 맞춤.
- `group`: `body`를 하나로 묶어 펼칠 수 있는 묶음.
- `parallel`: `branches`(각각 `id`, `label`, `body`)를 위아래로 나란히 놓음. 인코더·디코더, 두 탑, Inception 가지에 씀.

모델 최상위의 `links`는 멀리 떨어진 노드를 잇는 화살표입니다. `from`·`to`는 노드 id를 `/`로 이은 경로입니다(갈래 안은 `갈래묶음id/갈래id/노드id`).
같은 줄에 있으면 위로 넘어가는 호가 되고(U-Net), 다른 갈래에 있으면 갈래 사이로 내려갑니다. `to`가 `repeat`이면 층마다 가지를 칩니다(크로스 어텐션).

```json
"links": [{ "from": "ed/enc/layers", "to": "ed/dec/layers", "label": "인코더 출력 → 크로스 어텐션" }]
```

레이어 종류: `tokenizer` `embedding` `positional` `patchify` `attention` `crossattention` `mlp` `moe` `lstm` `gru` `norm` `lrn`
`conv` `deconv` `pool` `linear` `unembed` `activation` `dropout` `flatten` `concat` `sample` `similarity` `softmax` `input` `output`.
목록에 없는 종류를 적어도 기본 모양으로 그려집니다.

### 흐름 예시

```json
{
  "id": "capital",
  "title": "수도 이어 쓰기",
  "input": { "kind": "text", "text": "The capital of France is", "units": ["The", " capital", " of", " France", " is"], "ids": [464, 3139, 286, 4881, 318] },
  "output": {
    "kind": "generate",
    "readout": "last",
    "steps": [
      { "pick": " Paris", "id": 6342, "candidates": [[" Paris", 0.46], [" the", 0.12]] }
    ]
  },
  "notes": { "blocks": "이 단계에서 보여줄 설명 (키는 최상위 노드 id)" }
}
```

- `input.units`: 층을 지나갈 줄기 하나하나(토큰, 이미지 조각 등). 최대 24개.
- `input.ids`: 토큰 번호(선택). 없으면 화면용 임의 번호를 씁니다.
- `streams`: 갈래마다 다른 줄기가 지나갈 때 씁니다. 키는 갈래 경로(`ed/dec`), 값은 `units`와 선택 항목 `ids`, `grow`. `grow`가 참인 갈래에 고른 토큰이 붙습니다(디코더).
- `output.kind`: `generate`(고른 토큰을 붙이고 다시 통과), `classify`, `fill`, `reconstruct`.
- `output.readout`: 결과를 읽는 줄기. `last`, `first`, `pooled`(전부), 또는 순번.
- `output.steps`: 통과 한 번마다 고른 값과 후보 확률(작성자가 적는 예시 값).

## 세부 기술 항목 추가하기

1. 그림 컴포넌트를 `src/ui/tech/more.tsx`에 만듭니다. `({ t }: { t: number })`를 받아 `<Svg>`(320×170)를 돌려줍니다. `t`는 초 단위 시간입니다. 그림 속 글자는 `L('한국어', 'English')`로 쓰고, 영어가 320px 안에 들어가는지 확인합니다.
2. `src/ui/Techniques.tsx`의 `GROUPS` 중 아무 묶음에 항목(`id`, `term`, `name`, `keys`, `desc`, `render`)을 더합니다.
3. 같은 파일의 `TAXONOMY`에서 알맞은 작은 분류의 `ids`에 그 `id`를 넣습니다. 여기에 넣지 않으면 화면에 나오지 않습니다.

## 함정

- **캔버스 재사용 금지.** `MiniGallery`와 `ModelView`는 정리할 때 3D 컨텍스트를 버립니다. 같은 `<canvas>`로 다시 만들면 아무것도 그려지지 않습니다. 그래서 탭을 오갈 때는 캔버스를 새로 만들고, 갤러리의 묶음 필터처럼 캔버스가 그대로일 때는 `MiniGallery`를 다시 만들지 않고 `setItems`로 목록만 바꿉니다(`Gallery.tsx`).
- **시간은 0 이상으로.** `useClock`의 첫 프레임 시간이 음수가 될 수 있어 0으로 막아 둡니다. 그림에서 `배열[floor(t) % n]` 같은 식이 깨지지 않게 하기 위해서입니다.
- **글꼴이 늦게 오면** 판 앞면 글씨를 다시 그립니다(`ModelView` 생성자의 `document.fonts.load`).
- **Artifact 게시용 페이지**는 `<head>` 없이 조각으로 만들어야 해서 `scripts/make-artifact.mjs`가 따로 있습니다. Vercel은 `dist/`를 그대로 씁니다.

## 아직 없는 것

- 갈래 안의 계산이 동시에 일어나는 구조(Inception 가지)도 재생에서는 묶음 하나를 통째로 지나가는 것으로만 보여줍니다.
- Stable Diffusion처럼 여러 모델을 엮어 반복 실행하는 구성은 아직 넣지 않았습니다.
- GLM-5.4 스펙은 가중치와 설정 파일이 공개되기 전의 2차 자료 기준입니다. 공개되면 `src/models/glm-5-4.json`의 숫자를 고쳐야 합니다.
