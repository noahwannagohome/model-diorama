# Model Diorama

**English** · [한국어](README.ko.md)

[Open Model Diorama](https://modeldiorama.vercel.app/en/) · [Korean site](https://modeldiorama.vercel.app/)

Model Diorama is a web app for exploring neural network architectures in 3D and 2D, with animated illustrations of the techniques used to run them.
It is fully static, with no server (Vite + React + TypeScript + three.js).

- **Models tab**: pick a model to see its layers laid out as slabs. Zoom in to open up a block, and play back an example input flowing through the layers to an output.
- **Techniques tab**: animated diagrams of terms from architecture, quantization, parallelism, serving, metrics and generation settings.
- **Korean / English**: switch languages with the `한국어 | EN` toggle at the top right. On the deployed site, English pages live under `en/`.

The vectors, matrix patterns and candidate probabilities on screen are illustrative examples only. No real inference is run.

## Commands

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

On build, `scripts/build-search-pages.mjs` generates a static page for each built-in model and the techniques page in Korean (site root) and English (`en/`), plus a sitemap and robots.txt.
Pushing to `main` makes Vercel build and deploy the production site automatically.

## Languages

- UI strings are written as `L('한국어', 'English')` from `src/i18n.ts`. The language is fixed once per page load (the deployed page's language → `?lang=ko|en` in the URL → saved choice → browser language); switching reloads the page.
- English text for model specs lives in overlay files at `src/models/en/<same-name>.json`, containing only the translated strings. Nodes, branches and examples are matched by `id`, `links` and `steps` by index, and value arrays such as `units` and `candidates` are replaced whole (see `overlay`). Without an overlay, the English UI shows the original text.

## Where to look

Open only the file on the row that matches your change. For large files, search for the function name and read just that part instead of the whole file.

| Task | File | Look for |
|---|---|---|
| Add or edit a model | `src/models/*.json` | "Spec format" below |
| Add a new spec field | `src/spec/schema.ts` | `NodeSpec`, `nodeSchema` |
| Layer types, colors, descriptions, thickness, formulas | `src/spec/registry.ts` | `LAYER_TYPES`, `SYSTEMS`, `OPS`, `dimsOf`, `ownParams` |
| Slab placement, spacing, size | `src/layout/layout.ts` | `buildTree`, `computeLayout`, constants `H0 D0 GAP PAD` |
| Slab shape, matrix pattern, face text | `src/three/slabs.ts` | `buildSlab`, `faceTexture` |
| Camera, expanding, labels, 2D view | `src/three/ModelView.ts` | `setFocus`, `autoFocus`, `flyToBox`, `updateLabels`, `setFlat` |
| Residual and loop arrows | `src/three/ModelView.ts` | `updateLinks` |
| Branch layout, long-distance arrows | `src/layout/layout.ts`, `src/three/ModelView.ts` | the `parallel` branch of `place`, `updateModelLinks`, `updateLaneSpines` |
| Playback (speed, streams, numbers, labels) | `src/three/Flow.ts` | `durs`/`lead` in the constructor, `render`, `valueAt`, `makeValues` |
| Playback bar, info panel, top bar | `src/ui/Viewer.tsx` | `FlowBar`, `ValueView`, `Inspector` |
| Home screen, tabs, model cards, era sections | `src/ui/Gallery.tsx`, `src/three/Mini.ts` | `Gallery`, `ERAS`, `MiniGallery` |
| Technique entries and categories | `src/ui/tech/catalog.mjs`, `src/ui/Techniques.tsx` | `getTechniqueGroups` (entry text), `TAXONOMY` (categories) |
| Technique figures | `src/ui/Techniques.tsx`, `src/ui/tech/more.tsx` | figure component names (`MoE`, `DSA`, …) |
| Shared figure helpers | `src/ui/tech/kit.tsx` | `Svg`, `Txt`, `Rect`, `Line`, `Gpu`, `useClock` |
| Styles | `src/styles.css` | section comments (`/* ───── 뷰어 ───── */` etc.) |
| Page URLs, legacy hash links, saved "my models" | `src/ui/routes.ts`, `src/ui/App.tsx`, `src/spec/load.ts` | `readRoute`, `loadMine` |
| UI language (Korean/English), language toggle | `src/i18n.ts`, `src/ui/LangSwitch.tsx` | `L`, `switchLang`, `overlay` |
| English translations of model specs | `src/models/en/*.json` | "Languages" above |

## Code map

```
src/
  main.tsx              entry point
  i18n.ts               picks the UI language, L('한국어', 'English'), spec translation overlay
  styles.css            all styles (1,300 lines, split by section comments)
  models/*.json         model specs; drop a file in and it shows up in the gallery
  models/en/*.json      English translations of the specs (translated strings only)
  spec/
    schema.ts           spec validation (zod) and types
    registry.ts         layer types: name, system (color), thickness, description, default internals, formulas
    load.ts             loads model files and the "my models" saved in the browser
  layout/
    layout.ts           spec → tree (TNode) → layout (Box)
  three/
    slabs.ts            3D object and face texture for a single slab
    ModelView.ts        the viewer (900 lines): scene, camera, expanding, labels, arrows
    Flow.ts             playback (600 lines): time t → scene
    Mini.ts             miniatures on the gallery cards
  ui/
    App.tsx             picks the screen from the page URL
    routes.ts           deployed page paths and hash URLs
    Gallery.tsx         home screen and tabs
    Viewer.tsx          panels on the model screen (650 lines)
    ImportDialog.tsx    paste-a-spec dialog
    LangSwitch.tsx      한국어 / EN toggle
    Techniques.tsx      techniques tab: 20 figures + entry text + categories (950 lines)
    tech/kit.tsx        shared helpers for technique figures
    tech/more.tsx       30 more technique figures (850 lines)
scripts/make-artifact.mjs   builds the fragment page for publishing as a claude.ai Artifact (`npm run artifact`)
```

## How it works

**Coordinates.** Data flows left to right (+X). A slab is thin along X (thickness), stands along Y (H) and is deep along Z (D). In the layout, `u` is the X position and `len` the X length.

**Tree nodes (`TNode.kind`).**
- `leaf`: a layer with nothing more to expand
- `container`: something that shows its insides when expanded (block, attention, MLP, etc.)
- `transparent`: a structural node with no shape of its own that only lays out its children (`repeat`, `residual`, `loop`, the root)

**Expanding.** Only containers in `ModelView.expanded` are open. Open containers are drawn as a shell (`shell`), everything else as a slab (`slab`). `setFocus(node)` opens that node and its ancestors, and `autoFocus` opens and closes nodes automatically based on zoom. When the layout changes, `relayout` only updates target positions, and `updateVisuals` moves things toward them every frame.

**Playback.** The `Flow` scene is a pure function of time `t` (`render(t)`), so scrubbing the playback bar anywhere always gives the same scene. The step list is `stagesOf(root)` (the order visible with nothing expanded), and a `loop` adds the same steps several times. The representation changes from text → token IDs → vectors → logits → probabilities, at the points `iTok`, `iVec`, `iLogit` and `iProb`.

**Branches.** The branches of a `parallel` node sit in vertically separated lanes. `Box.v` in the layout is the vertical center, and is 0 outside branches. Playback goes through branches in turn (top first); when the branch changes, the streams fade out and reappear as the new branch's streams. A "segment" in `Flow` is a run of consecutive steps in the same branch, and each segment has its own tokenize and embed points.

**2D view.** There is no separate camera: the view is a very narrow field of view looking from far away straight on (`setFlat`), so the rest of the code is the same as in 3D.

**URLs.** On the production site, built-in models live at `models/<model-id>/` and techniques at `tech/`, with English pages under `en/` in the same structure. Legacy `#model-id` and `#tech` links still open. Models you add yourself and the standalone Artifact use hash URLs.

## Spec format

Drop a JSON file into `src/models/` and it appears in the gallery. Put its English translation in `src/models/en/` under the same name (see "Languages" above). If the format is wrong, the gallery shows what is wrong below the cards.
You can also paste JSON into "Add model from spec" on screen to check it right away (saved in that browser only).

```json
{
  "id": "my-model",
  "name": "My model",
  "family": "Decoder transformer",
  "group": "Transformer",
  "org": "Who made it",
  "year": 2024,
  "params": "10M",
  "summary": "A sentence or two about the model",
  "graph": [],
  "examples": []
}
```

`group` is used for the gallery's group filter, and `year` decides which era section the model goes in.

### Nodes

`graph` is the list of nodes from input to output (left to right).

| Field | Description |
|---|---|
| `id` | A name unique within its list (letters, digits, `-`, `_`) |
| `type` | Layer type or structure type |
| `label`, `desc` | Name and description shown on screen (defaults from the type if omitted) |
| `footprint` | Scale of the slab face. Inherited by child nodes (for showing resolution shrinking in CNNs) |
| `thickness` | Scale of the slab thickness. Inherited by child nodes (for showing channels growing in CNNs) |
| `detail` | Inner nodes shown when expanded. `attention`, `mlp` and `moe` get a default structure without it |
| `params` | Set the parameter count directly (otherwise computed from attributes) |
| Others | Attributes such as `heads`, `dim`, `hidden`, `kernel` are shown in the info panel and on the slab face as written |

Structure types:

- `repeat`: repeated `count` times. `body` holds the nodes to repeat, `unit` names one repetition.
- `residual`: a residual connection around `body`. The skip arrow and ⊕ are added automatically.
- `loop`: passes through `body` `count` times with the same weights. A backward arrow is added, and playback goes through it that many times.
  With `"recurrent": true` it is treated as recurrence over time (RNN), and each pass reads one more token during playback. Match `count` to the number of tokens in the example.
- `group`: bundles `body` into one expandable group.
- `parallel`: places `branches` (each with `id`, `label`, `body`) one above the other. Used for encoder/decoder, two towers and Inception branches.

The model's top-level `links` are arrows between distant nodes. `from` and `to` are paths of node IDs joined by `/` (inside branches: `parallel-id/branch-id/node-id`).
In the same lane they become an arc over the top (U-Net); across branches they run down between the branches. If `to` is a `repeat`, the arrow fans out to every layer (cross-attention).

```json
"links": [{ "from": "ed/enc/layers", "to": "ed/dec/layers", "label": "Encoder output → cross-attention" }]
```

Layer types: `tokenizer` `embedding` `positional` `patchify` `attention` `crossattention` `mlp` `moe` `lstm` `gru` `norm` `lrn`
`conv` `deconv` `pool` `linear` `unembed` `activation` `dropout` `flatten` `concat` `sample` `similarity` `softmax` `input` `output`.
Types not in this list are still drawn with a default shape.

### Flow examples

```json
{
  "id": "capital",
  "title": "Continuing a sentence about a capital",
  "input": { "kind": "text", "text": "The capital of France is", "units": ["The", " capital", " of", " France", " is"], "ids": [464, 3139, 286, 4881, 318] },
  "output": {
    "kind": "generate",
    "readout": "last",
    "steps": [
      { "pick": " Paris", "id": 6342, "candidates": [[" Paris", 0.46], [" the", 0.12]] }
    ]
  },
  "notes": { "blocks": "Text to show at this step (key is a top-level node id)" }
}
```

- `input.units`: each stream that passes through the layers (tokens, image patches, etc.). Up to 24.
- `input.ids`: token IDs (optional). Without them, made-up IDs are shown.
- `streams`: for when different streams pass through different branches. Keys are branch paths (`ed/dec`), values are `units` plus optional `ids` and `grow`. Picked tokens are appended to the branch whose `grow` is true (the decoder).
- `output.kind`: `generate` (append the picked token and pass through again), `classify`, `fill`, `reconstruct`.
- `output.readout`: the stream the result is read from: `last`, `first`, `pooled` (all), or an index.
- `output.steps`: the picked value and candidate probabilities for each pass (example values written by the author).

## Adding a technique entry

1. Create a figure component in `src/ui/tech/more.tsx`. It takes `({ t }: { t: number })` and returns an `<Svg>` (320×170). `t` is time in seconds. Write figure text as `L('한국어', 'English')` and check that the English fits within 320px.
2. Add the bilingual entry to `getTechniqueGroups` in `src/ui/tech/catalog.mjs`. Register its figure under the same ID in `diagrams` in `src/ui/Techniques.tsx`.
3. Put that `id` in the `ids` of the right subcategory in `TAXONOMY` in the same file. Entries not listed there don't appear on screen.

## Pitfalls

- **Don't reuse canvases.** `MiniGallery` and `ModelView` discard their 3D context when disposed, so recreating them on the same `<canvas>` draws nothing. Switching tabs therefore creates a new canvas, and when the canvas stays (like the gallery's group filter), `MiniGallery` is not recreated; only its list is swapped with `setItems` (`Gallery.tsx`).
- **Keep time at 0 or above.** The first frame time from `useClock` can be negative, so it is clamped to 0. This keeps expressions like `array[floor(t) % n]` in figures from breaking.
- **If fonts load late,** the slab face text is redrawn (`document.fonts.load` in the `ModelView` constructor).
- **The Artifact page** has to be a fragment without `<head>`, which is why `scripts/make-artifact.mjs` exists. Vercel serves `dist/` as is.

## Not yet supported

- Structures where branches compute at the same time (Inception branches) are played back as passing through the whole group at once.
- Setups that chain several models and run them repeatedly, like Stable Diffusion, are not included yet.
- The GLM-5.4 spec is based on secondary sources from before the weights and config files were released. Once they are released, the numbers in `src/models/glm-5-4.json` need updating.
