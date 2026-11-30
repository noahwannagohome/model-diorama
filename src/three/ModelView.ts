import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { ModelSpec } from '../spec/schema';
import { colorOf } from '../spec/registry';
import { L } from '../i18n';
import {
  buildTree,
  computeLayout,
  containerAncestors,
  edgeNode,
  expandedLength,
  findNode,
  inSystem,
  stagesOf,
  walk,
  type Box,
  type Layout,
  type TNode,
} from '../layout/layout';
import { buildShell, buildSlab, clearFaceTextures, type ShellObject } from './slabs';

export const STAGE_COLOR = 0x06080d;

/**
 * 좌표: 데이터는 왼쪽에서 오른쪽(+X)으로 흐른다. 판은 Y로 서 있고 Z로 깊다.
 * u = 흐름 방향 위치, len = 흐름 방향 길이.
 */
interface Visual {
  key: string;
  node: TNode;
  mode: 'slab' | 'shell';
  obj: THREE.Object3D;
  mats: THREE.MeshPhysicalMaterial[];
  faceMats: THREE.MeshBasicMaterial[];
  shell?: ShellObject;
  /** 앞면에 이름이 새겨져 있는가 */
  named: boolean;
  H: number;
  D: number;
  /** 세로 중심 (갈래 안에서는 0이 아니다) */
  vy: number;
  /** 판의 고정 두께 */
  t: number;
  u: number;
  tu: number;
  /** 껍데기의 현재/목표 길이 */
  len: number;
  tlen: number;
  op: number;
  alive: boolean;
  glow: number;
  tglow: number;
}

interface Link {
  group: THREE.Group;
  tube: THREE.Mesh;
  cone: THREE.Mesh;
  key: string;
}

export interface ViewEvents {
  onSelect: (node: TNode | null) => void;
  onFocus: (node: TNode | null) => void;
}

interface Tween {
  t: number;
  dur: number;
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
}

const DEFAULT_DIR = new THREE.Vector3(-0.42, 0.27, 1).normalize();
const reducedMotion = () =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export class ModelView {
  readonly root: TNode;
  readonly stages: TNode[];
  readonly scene = new THREE.Scene();
  readonly flowGroup = new THREE.Group();
  focusNode: TNode | null = null;
  selected: TNode | null = null;
  /** 매 프레임 호출 (흐름 재생이 사용) */
  onTick: ((dt: number) => void) | null = null;

  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private expanded = new Set<string>();
  private layout!: Layout;
  private shift = 0;
  private maxH = 5;
  private visuals = new Map<string, Visual>();
  private modelGroup = new THREE.Group();
  private links = new Map<string, Link>();
  private laneSpines = new Map<string, THREE.Mesh>();
  private modelLinks: { from: string; to: string; label?: string }[];
  private modelLinkObjs = new Map<string, { group: THREE.Group; key: string; mid: THREE.Vector3; label: string; side: boolean }>();
  private linkMat = new THREE.MeshBasicMaterial({ color: 0x8ef0c9, toneMapped: false });
  private skipMat: THREE.MeshBasicMaterial;
  private loopMat: THREE.MeshBasicMaterial;
  private spine: THREE.Mesh;
  private inArrow: THREE.Mesh;
  private outArrow: THREE.Mesh;
  private floor: THREE.Mesh;
  private labelEls = new Map<string, HTMLElement>();
  private bracketEls = new Map<string, HTMLElement>();
  private tween: Tween | null = null;
  private raf = 0;
  private last = 0;
  private frame = 0;
  private hover: TNode | null = null;
  private system: string | null = null;
  private flowMode = false;
  private glowId: string | null = null;
  private glowAmount = 0;
  private quietUntil = 0;
  private openDist = new Map<string, number>();
  private ro: ResizeObserver;
  private down: { x: number; y: number } | null = null;
  private lastTap = 0;
  private raycaster = new THREE.Raycaster();
  private disposed = false;
  private instant = reducedMotion();
  private flat = false;

  constructor(
    private container: HTMLElement,
    private labelLayer: HTMLElement,
    model: ModelSpec,
    private events: ViewEvents,
  ) {
    this.root = buildTree(model);
    this.stages = stagesOf(this.root);
    this.modelLinks = model.links ?? [];

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.touchAction = 'none';

    this.scene.background = new THREE.Color(STAGE_COLOR);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.3;
    pmrem.dispose();

    const key = new THREE.DirectionalLight(0xfff1dc, 1.25);
    key.position.set(-8, 12, 12);
    const rim = new THREE.DirectionalLight(0x86a8ff, 0.9);
    rim.position.set(10, 4, -10);
    this.scene.add(key, rim, new THREE.AmbientLight(0x8090b0, 0.3));

    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 900);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09;
    this.controls.minDistance = 2.5;
    this.controls.maxDistance = 420;
    this.controls.zoomToCursor = true;
    this.controls.addEventListener('start', () => {
      this.tween = null;
    });

    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), 0.6, 0.55, 0.92));
    this.composer.addPass(new OutputPass());

    this.scene.add(this.modelGroup, this.flowGroup);

    this.skipMat = new THREE.MeshBasicMaterial({ color: 0xeef3ff, toneMapped: false });
    this.loopMat = new THREE.MeshBasicMaterial({ color: 0xf3cd86, toneMapped: false });
    const pathMat = new THREE.MeshBasicMaterial({ color: 0x9fb4dd, transparent: true, opacity: 0.7 });
    this.spine = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 10), pathMat);
    this.spine.rotation.z = Math.PI / 2;
    const coneGeo = new THREE.ConeGeometry(0.13, 0.34, 16);
    this.inArrow = new THREE.Mesh(coneGeo, pathMat);
    this.outArrow = new THREE.Mesh(coneGeo, pathMat);
    this.inArrow.rotation.z = this.outArrow.rotation.z = -Math.PI / 2;
    this.modelGroup.add(this.spine, this.inArrow, this.outArrow);
    this.floor = this.makeFloor();
    this.scene.add(this.floor);

    this.relayout(null);
    this.snap();
    this.resize();
    this.resetCamera(false);

    // 글꼴이 늦게 도착하면 판에 새긴 이름을 새 글꼴로 다시 그린다
    const names: string[] = [];
    walk(this.root, (n) => names.push(n.label));
    document.fonts
      ?.load("600 20px 'IBM Plex Sans KR'", names.join(''))
      .then((faces) => {
        if (this.disposed || !faces.length) return;
        clearFaceTextures();
        for (const v of [...this.visuals.values()]) this.disposeVisual(v);
        this.visuals.clear();
        this.relayout(null);
        this.snap();
      })
      .catch(() => {});

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointerup', this.onPointerUp);
    el.addEventListener('pointermove', this.onPointerMove);
    el.addEventListener('pointerleave', this.onPointerLeave);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  /* ───────── 공개 API ───────── */

  /** node(와 그 조상)를 펼친다. null이면 전부 접는다. keep은 화면에서 제자리에 둘 노드. */
  setFocus(node: TNode | null, fly = true, keep: TNode | null = null) {
    const target = node && node.kind === 'transparent' ? this.nearestContainer(node) : node;
    const focus = target && target.kind === 'container' ? target : target ? this.nearestContainer(target) : null;
    const anchor = keep ?? target ?? this.focusNode;
    this.expanded = new Set(focus ? [...containerAncestors(focus), focus].map((n) => n.id) : []);
    const changed = focus !== this.focusNode;
    this.focusNode = focus;
    this.relayout(anchor);
    if (changed) this.events.onFocus(focus);
    this.quietUntil = performance.now() + 900;
    if (fly) {
      if (!target) this.resetCamera(true);
      else this.flyToNode(target);
    }
    // 펼친 시점의 거리를 기억해 두고, 그보다 충분히 멀어지면 저절로 접는다
    for (const id of [...this.openDist.keys()]) if (!this.expanded.has(id)) this.openDist.delete(id);
    for (const id of this.expanded) {
      if (this.openDist.has(id) && !(fly && id === focus?.id)) continue;
      const b = this.layout.boxes.get(id);
      if (!b) continue;
      const center = new THREE.Vector3(b.u + this.shift, 0, 0);
      const from = fly && this.tween ? this.tween.toPos : this.camera.position;
      this.openDist.set(id, from.distanceTo(center));
    }
  }

  focusUp() {
    if (!this.focusNode) return;
    this.setFocus(this.nearestContainer(this.focusNode), true);
  }

  select(node: TNode | null) {
    this.selected = node;
    this.events.onSelect(node);
  }

  /**
   * 2D 보기: 정면에서 원근 없이 본다. 판의 앞면만 보여 평면 구조도처럼 된다.
   * (화각을 아주 좁히고 멀리서 보는 방식이라 나머지 계산은 3D와 같다)
   */
  setFlat(on: boolean) {
    if (this.flat === on) return;
    this.flat = on;
    this.tween = null;
    this.camera.fov = on ? 4 : 30;
    this.camera.near = on ? 4 : 0.1;
    this.camera.far = on ? 12000 : 900;
    this.camera.updateProjectionMatrix();
    this.controls.enableRotate = !on;
    this.controls.minDistance = on ? 18 : 2.5;
    this.controls.maxDistance = on ? 3600 : 420;
    this.controls.mouseButtons.LEFT = on ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
    this.controls.touches.ONE = on ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
    const dir = this.viewDir();
    const f = this.focusNode;
    const b = f ? this.layout.boxes.get(f.id) : null;
    if (b) this.flyToBox(b.u + this.shift, b.len + 1, b.H + 1.4, dir, false, b.v);
    else this.resetCamera(false);
    this.quietUntil = performance.now() + 900;
    for (const id of this.expanded) {
      const eb = this.layout.boxes.get(id);
      if (eb) this.openDist.set(id, this.camera.position.distanceTo(new THREE.Vector3(eb.u + this.shift, 0, 0)));
    }
  }

  private viewDir(): THREE.Vector3 {
    return this.flat ? new THREE.Vector3(0, 0, 1) : DEFAULT_DIR.clone();
  }

  setSystemFilter(system: string | null) {
    this.system = system;
  }

  setFlowMode(on: boolean) {
    this.flowMode = on;
    if (!on) this.glowId = null;
  }

  setStageGlow(id: string | null, amount: number) {
    this.glowId = id;
    this.glowAmount = amount;
  }

  resetCamera(animate = true) {
    const len = this.layout.length;
    this.flyToBox(this.shift + len / 2 - 0.6, len + 5.2, this.maxH + (this.flat ? 3.4 : 1.8), this.viewDir(), animate);
  }

  /** 3D 좌표가 화면의 어디에 오는지 */
  project(x: number, y: number, z: number): { x: number; y: number; ok: boolean } {
    const v = this.screen(x, y, z, new THREE.Vector3());
    return { x: v.x, y: v.y, ok: v.z < 1 };
  }

  /** 단계의 현재(애니메이션 중인) 위치 */
  stageBox(node: TNode): { u: number; len: number; H: number; D: number; v: number } {
    const v = this.visualOf(node);
    if (v) return { u: v.u, len: v.mode === 'shell' ? v.len : v.t, H: v.H, D: v.D, v: v.vy };
    const b = this.layout.boxes.get(node.id)!;
    return { u: b.u + this.shift, len: b.len, H: b.H, D: b.D, v: b.v };
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.controls.dispose();
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.onPointerDown);
    el.removeEventListener('pointerup', this.onPointerUp);
    el.removeEventListener('pointermove', this.onPointerMove);
    el.removeEventListener('pointerleave', this.onPointerLeave);
    for (const v of this.visuals.values()) this.disposeVisual(v);
    for (const l of this.links.values()) l.tube.geometry.dispose();
    this.labelLayer.replaceChildren();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    el.remove();
  }

  /* ───────── 배치와 애니메이션 ───────── */

  private nearestContainer(n: TNode): TNode | null {
    for (let p = n.parent; p; p = p.parent) if (p.kind === 'container') return p;
    return null;
  }

  private visualOf(node: TNode): Visual | undefined {
    const shell = this.visuals.get(node.id + '|shell');
    const slab = this.visuals.get(node.id + '|slab');
    if (shell && slab) return shell.alive ? shell : slab;
    return shell ?? slab;
  }

  /** 구조 노드(반복·잔차·순환)의 맨 앞/맨 뒤에 실제로 그려진 것 */
  private edgeVisual(n: TNode, last: boolean): Visual | undefined {
    let cur = n;
    while (cur.kind === 'transparent' && cur.children.length) cur = cur.children[last ? cur.children.length - 1 : 0];
    return this.visualOf(cur);
  }

  private snap() {
    for (const v of this.visuals.values()) {
      v.u = v.tu;
      v.len = v.tlen;
      v.op = 1;
    }
  }

  private relayout(anchor: TNode | null) {
    const prev = anchor ? (this.visualOf(anchor)?.u ?? null) : null;
    this.layout = computeLayout(this.root, this.expanded);
    if (anchor && prev !== null) {
      const b = this.layout.boxes.get(anchor.id);
      if (b) this.shift = prev - b.u;
    }
    this.maxH = 1;
    const wanted = new Set<string>();
    for (const b of this.layout.boxes.values()) {
      if (b.mode === 'none') continue;
      this.maxH = Math.max(this.maxH, 2 * (Math.abs(b.v) + b.H / 2));
      const key = `${b.node.id}|${b.mode}`;
      wanted.add(key);
      let v = this.visuals.get(key);
      if (!v) {
        v = this.createVisual(b, key);
        v.u = this.spawnU(b.node) ?? b.u + this.shift;
        this.visuals.set(key, v);
      }
      v.alive = true;
      v.tu = b.u + this.shift;
      v.tlen = b.len;
    }
    for (const v of this.visuals.values()) {
      if (wanted.has(v.key)) continue;
      v.alive = false;
      const home = this.visibleHome(v.node);
      if (home) v.tu = home.u + this.shift;
    }
  }

  /** 새로 나타나는 노드가 출발할 위치: 같은 노드의 다른 모습, 없으면 가까운 조상 */
  private spawnU(node: TNode): number | null {
    for (let n: TNode | null = node; n; n = n.parent) {
      const v = this.visualOf(n);
      if (v) return v.u;
    }
    return null;
  }

  private visibleHome(node: TNode): Box | null {
    for (let n: TNode | null = node; n; n = n.parent) {
      const b = this.layout.boxes.get(n.id);
      if (b && b.mode !== 'none') return b;
    }
    return null;
  }

  private createVisual(b: Box, key: string): Visual {
    const base = {
      key,
      node: b.node,
      mode: b.mode as 'slab' | 'shell',
      H: b.H,
      D: b.D,
      vy: b.v,
      t: b.len,
      u: 0,
      tu: 0,
      len: b.len,
      tlen: b.len,
      op: 0,
      alive: true,
      glow: 0,
      tglow: 0,
    };
    if (b.mode === 'shell') {
      const shell = buildShell(colorOf(b.node.type));
      this.modelGroup.add(shell.obj);
      return { ...base, obj: shell.obj, mats: [], faceMats: [], shell, named: false };
    }
    const slab = buildSlab(b.node, b.len, b.H, b.D);
    slab.obj.traverse((o) => {
      o.userData.visual = key;
    });
    this.modelGroup.add(slab.obj);
    return { ...base, obj: slab.obj, mats: slab.mats, faceMats: slab.faceMats, named: slab.named };
  }

  private disposeVisual(v: Visual) {
    this.modelGroup.remove(v.obj);
    v.mats.forEach((m) => m.dispose());
    v.faceMats.forEach((m) => m.dispose());
    v.shell?.line.dispose();
    v.shell?.face.dispose();
  }

  private matches(node: TNode): boolean {
    return !this.system || inSystem(node, this.system);
  }

  private updateVisuals(dt: number) {
    const k = this.instant ? 1 : 1 - Math.exp(-dt * 8.5);
    let minU = Infinity;
    let maxU = -Infinity;
    let min0 = Infinity;
    let max0 = -Infinity;
    for (const v of [...this.visuals.values()]) {
      v.u += (v.tu - v.u) * k;
      v.len += (v.tlen - v.len) * k;
      const dim = this.matches(v.node) ? 1 : 0.07;
      v.op += ((v.alive ? dim : 0) - v.op) * k;
      if (!v.alive && v.op < 0.02) {
        this.disposeVisual(v);
        this.visuals.delete(v.key);
        continue;
      }
      const glowing =
        this.glowId !== null && (v.node.id === this.glowId || v.node.id.startsWith(this.glowId + '/'));
      const isSel = this.selected === v.node;
      const isHover = this.hover === v.node;
      v.tglow = (glowing ? this.glowAmount : 0) + (isSel ? 0.55 : 0) + (isHover ? 0.22 : 0);
      v.glow += (v.tglow - v.glow) * Math.min(1, k * 1.6);

      v.obj.position.x = v.u;
      v.obj.position.y = v.vy;
      if (v.mode === 'shell' && v.shell) {
        v.obj.scale.set(Math.max(0.01, v.len), v.H + 0.16, v.D + 0.16);
        v.shell.line.opacity = v.op * (isSel ? 0.95 : 0.42);
        v.shell.face.opacity = v.op * 0.05;
      } else {
        const s = 0.9 + 0.1 * Math.min(1, v.op / Math.max(dim, 0.01));
        v.obj.scale.setScalar(v.alive ? s : 1);
        const glass = this.flowMode ? 0.4 : 1;
        for (const m of v.mats) {
          m.opacity = v.op * glass;
          m.depthWrite = m.opacity > 0.3;
          m.emissiveIntensity = 0.05 + v.glow * 0.85;
        }
        for (const m of v.faceMats) m.opacity = v.op * (this.flowMode ? 0.34 : 1);
      }
      if (v.alive) {
        const half = (v.mode === 'shell' ? v.len : v.t) / 2;
        minU = Math.min(minU, v.u - half);
        maxU = Math.max(maxU, v.u + half);
        if (!v.node.lane) {
          min0 = Math.min(min0, v.u - half);
          max0 = Math.max(max0, v.u + half);
        }
      }
    }
    const firstS = this.stageBox(this.stages[0]);
    const lastS = this.stageBox(this.stages[this.stages.length - 1]);
    const startsInLane = !!this.stages[0].lane;
    const endsInLane = !!this.stages[this.stages.length - 1].lane;
    if (minU < maxU) {
      const mid = (minU + maxU) / 2;
      // 가운데 줄: 갈래 밖의 판들만 잇는다
      this.spine.visible = min0 < max0;
      if (min0 < max0) {
        const a = min0 - (startsInLane ? 0.3 : 2.2);
        const b = max0 + (endsInLane ? 0.3 : 1.2);
        this.spine.position.x = (a + b) / 2;
        this.spine.scale.y = b - a;
      }
      this.inArrow.position.set(firstS.u - firstS.len / 2 - 0.28, firstS.v, 0);
      this.outArrow.position.set(lastS.u + lastS.len / 2 + 1.2, lastS.v, 0);
      this.updateLaneSpines();
      this.floor.position.x = mid;
      this.floor.position.y = -this.maxH / 2 - 1.3;
      this.floor.scale.x = (maxU - minU + 12) / 34;
    }
    this.updateLinks();
    this.updateModelLinks();
  }

  /**
   * 구조도의 화살표.
   * - 잔차 연결: 블록 위로 넘어가 ⊕ 로 내려온다.
   * - 순환 구간: 끝에서 아래로 돌아 시작으로 되돌아간다.
   */
  private updateLinks() {
    const seen = new Set<string>();
    walk(this.root, (n) => {
      if (n.role !== 'residual' && n.role !== 'loop') return;
      const first = this.edgeVisual(n, false);
      const lastV = this.edgeVisual(n, true);
      if (!first || !lastV || !first.alive || !lastV.alive) return;
      const half = (v: Visual) => (v.mode === 'shell' ? v.len : v.t) / 2;
      let pts: THREE.Vector3[];
      let tip: THREE.Vector3;
      let down: boolean;
      if (n.role === 'residual') {
        const x0 = first.u - half(first) - 0.11;
        const x1 = lastV.u;
        const cy = first.vy;
        const top = cy + first.H / 2 + 0.42;
        pts = [new THREE.Vector3(x0, cy, 0), new THREE.Vector3(x0, top, 0), new THREE.Vector3(x1, top, 0), new THREE.Vector3(x1, cy + 0.52, 0)];
        tip = new THREE.Vector3(x1, cy + 0.4, 0);
        down = true;
      } else {
        const x1 = lastV.u + half(lastV) + 0.2;
        const x0 = first.u - half(first) - 0.2;
        // 앞쪽에서 잘 보이도록 판 앞면 바로 앞을 지나게 한다
        const zf = first.D / 2 + 0.3;
        const cy = first.vy;
        const bot = cy - Math.max(first.H, lastV.H) / 2 - 0.8;
        const end = cy - 0.5;
        pts = [new THREE.Vector3(x1, cy, zf), new THREE.Vector3(x1, bot, zf), new THREE.Vector3(x0, bot, zf), new THREE.Vector3(x0, end, zf)];
        tip = new THREE.Vector3(x0, end + 0.14, zf);
        down = false;
      }
      seen.add(n.id);
      const key = pts.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join('|');
      let link = this.links.get(n.id);
      if (link && link.key === key) return;
      const geo = new THREE.TubeGeometry(roundedPath(pts, 0.3), 48, n.role === 'loop' ? 0.09 : 0.05, 8, false);
      if (!link) {
        const mat = n.role === 'loop' ? this.loopMat : this.skipMat;
        const tube = new THREE.Mesh(geo, mat);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(n.role === 'loop' ? 0.22 : 0.12, n.role === 'loop' ? 0.4 : 0.28, 14), mat);
        const group = new THREE.Group();
        group.add(tube, cone);
        this.modelGroup.add(group);
        link = { group, tube, cone, key };
        this.links.set(n.id, link);
      } else {
        link.tube.geometry.dispose();
        link.tube.geometry = geo;
        link.key = key;
      }
      link.cone.position.copy(tip);
      link.cone.rotation.z = down ? Math.PI : 0;
    });
    for (const [id, link] of this.links) {
      if (seen.has(id)) continue;
      this.modelGroup.remove(link.group);
      link.tube.geometry.dispose();
      link.cone.geometry.dispose();
      this.links.delete(id);
    }
  }

  /** 갈래마다 그 갈래의 판들을 잇는 중심선 */
  private updateLaneSpines() {
    const lastStage = this.stages[this.stages.length - 1];
    const seen = new Set<string>();
    walk(this.root, (n) => {
      if (n.role !== 'lane') return;
      const a = this.edgeVisual(n, false);
      const z = this.edgeVisual(n, true);
      if (!a || !z || !a.alive || !z.alive) return;
      seen.add(n.id);
      let mesh = this.laneSpines.get(n.id);
      if (!mesh) {
        mesh = new THREE.Mesh(this.spine.geometry, this.spine.material);
        mesh.rotation.z = Math.PI / 2;
        this.modelGroup.add(mesh);
        this.laneSpines.set(n.id, mesh);
      }
      const half = (v: Visual) => (v.mode === 'shell' ? v.len : v.t) / 2;
      const inner = n.cdepth > 0; // 묶음 안의 갈래는 껍데기 밖으로 나가지 않게 짧게
      const x0 = a.u - half(a) - (inner ? 0.3 : 0.9);
      const x1 = z.u + half(z) + (lastStage.lane === n.id ? 1.2 : inner ? 0.3 : 0.35);
      mesh.position.set((x0 + x1) / 2, a.vy, 0);
      mesh.scale.y = x1 - x0;
    });
    for (const [id, mesh] of this.laneSpines) {
      if (seen.has(id)) continue;
      this.modelGroup.remove(mesh);
      this.laneSpines.delete(id);
    }
  }

  /** 접힌 묶음 안에 있으면 그 묶음을 대신 가리킨다 */
  private shownVisual(node: TNode): Visual | undefined {
    for (let n: TNode | null = edgeNode(node, false); n; n = n.parent) {
      const v = this.visualOf(n);
      if (v && v.alive) return v;
    }
    return undefined;
  }

  /**
   * 스펙의 links: 멀리 떨어진 노드를 잇는 화살표.
   * - 같은 줄에 있으면 위로 넘어가는 호 (U-Net의 건너뛰기 연결)
   * - 다른 갈래에 있으면 갈래 사이로 내려가는 선. 받는 쪽이 반복 묶음이면 층마다 가지를 친다 (크로스 어텐션)
   */
  private updateModelLinks() {
    this.modelLinks.forEach((L, li) => {
      const fromNode = findNode(this.root, L.from);
      const toNode = findNode(this.root, L.to);
      const A = fromNode ? this.shownVisualLast(fromNode) : undefined;
      const targets: Visual[] = [];
      if (toNode) {
        const list = toNode.role === 'repeat' ? toNode.children : [toNode];
        for (const t of list) {
          const v = this.shownVisual(t);
          if (v && !targets.includes(v)) targets.push(v);
        }
      }
      const id = `link:${li}`;
      const old = this.modelLinkObjs.get(id);
      if (!A || !targets.length) {
        if (old) {
          this.modelGroup.remove(old.group);
          old.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
          this.modelLinkObjs.delete(id);
        }
        return;
      }
      const half = (v: Visual) => (v.mode === 'shell' ? v.len : v.t) / 2;
      const paths: THREE.Vector3[][] = [];
      const tips: { p: THREE.Vector3; down: boolean }[] = [];
      let mid: THREE.Vector3;
      let side = false;
      const B = targets[0];
      if (Math.abs(A.vy - B.vy) < 0.5) {
        // 같은 줄: 위로 넘어간다
        const top = Math.max(A.vy + A.H / 2, B.vy + B.H / 2) + 0.55;
        paths.push([
          new THREE.Vector3(A.u, A.vy + A.H / 2, 0),
          new THREE.Vector3(A.u, top, 0),
          new THREE.Vector3(B.u, top, 0),
          new THREE.Vector3(B.u, B.vy + B.H / 2 + 0.3, 0),
        ]);
        tips.push({ p: new THREE.Vector3(B.u, B.vy + B.H / 2 + 0.16, 0), down: true });
        mid = new THREE.Vector3((A.u + B.u) / 2, top, 0);
      } else {
        // 다른 갈래: 보내는 쪽 끝에서 나와 갈래 사이를 지나 받는 쪽으로 들어간다
        const down = A.vy > B.vy;
        const sgn = down ? 1 : -1;
        const rail = (A.vy - sgn * (A.H / 2) + B.vy + sgn * (B.H / 2)) / 2;
        const xs = targets.map((t) => t.u);
        const x0 = A.u + half(A) + 0.3;
        const xMin = Math.min(x0, ...xs);
        const xMax = Math.max(x0, ...xs);
        paths.push([new THREE.Vector3(A.u + half(A), A.vy, 0), new THREE.Vector3(x0, A.vy, 0), new THREE.Vector3(x0, rail, 0)]);
        paths.push([new THREE.Vector3(xMin, rail, 0), new THREE.Vector3(xMax, rail, 0)]);
        for (const t of targets) {
          const edge = t.vy + sgn * (t.H / 2);
          paths.push([new THREE.Vector3(t.u, rail, 0), new THREE.Vector3(t.u, edge + sgn * 0.22, 0)]);
          tips.push({ p: new THREE.Vector3(t.u, edge + sgn * 0.12, 0), down });
        }
        // 설명은 보내는 쪽에서 내려오는 선 옆에 둔다
        mid = new THREE.Vector3(x0 + 0.2, (A.vy - sgn * (A.H / 2) + rail) / 2 - sgn * 0.1, 0);
        side = true;
      }
      const key = paths.map((pp) => pp.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(';')).join('|');
      if (old && old.key === key) return;
      if (old) {
        this.modelGroup.remove(old.group);
        old.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      }
      const group = new THREE.Group();
      for (const pp of paths) group.add(new THREE.Mesh(new THREE.TubeGeometry(roundedPath(pp, 0.25), Math.max(8, pp.length * 12), 0.05, 8, false), this.linkMat));
      for (const tp of tips) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.26, 12), this.linkMat);
        cone.position.copy(tp.p);
        cone.rotation.z = tp.down ? Math.PI : 0;
        group.add(cone);
      }
      this.modelGroup.add(group);
      this.modelLinkObjs.set(id, { group, key, mid, label: L.label ?? '', side });
    });
  }

  private shownVisualLast(node: TNode): Visual | undefined {
    for (let n: TNode | null = edgeNode(node, true); n; n = n.parent) {
      const v = this.visualOf(n);
      if (v && v.alive) return v;
    }
    return undefined;
  }

  private makeFloor(): THREE.Mesh {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, 'rgba(120,150,220,0.4)');
    grad.addColorStop(0.45, 'rgba(70,95,160,0.12)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 22),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    m.rotation.x = -Math.PI / 2;
    return m;
  }

  /* ───────── 카메라 ───────── */

  private viewH(dist: number) {
    return 2 * dist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
  }

  /** 패널에 가리지 않는 영역 */
  private free() {
    const size = this.renderer.getSize(new THREE.Vector2());
    const narrow = size.x < 760;
    return {
      size,
      narrow,
      usableW: Math.max(220, size.x - (narrow ? 0 : 600)),
      usableH: Math.max(200, size.y - (narrow ? 300 : 250)),
      insetTop: narrow ? 40 : 30,
      insetBottom: narrow ? 240 : 190,
    };
  }

  private flyToNode(node: TNode) {
    const b = this.layout.boxes.get(node.id);
    if (!b) return;
    const len = node.kind === 'container' ? b.len + 1 : Math.max(b.len * 5, 3.2);
    let dir = this.viewDir();
    if (!this.flat) {
      dir = this.camera.position.clone().sub(this.controls.target).normalize();
      dir.y = THREE.MathUtils.clamp(dir.y, 0.1, 0.5);
      if (Math.abs(dir.z) < 0.5) dir.z = dir.z < 0 ? -0.6 : 0.6;
      dir.normalize();
    }
    this.flyToBox(b.u + this.shift, len, b.H + (this.flat ? 3 : 1.4), dir, true, b.v);
  }

  private flyToBox(cu: number, len: number, height: number, dir: THREE.Vector3, animate: boolean, cy = 0) {
    const f = this.free();
    const t = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const distW = ((len * 1.06) / (2 * t * this.camera.aspect)) * (f.size.x / f.usableW);
    const distH = ((height * 1.1) / (2 * t)) * (f.size.y / f.usableH);
    const dist = Math.max(distW, distH) + 2;
    const worldPerPx = (2 * dist * t) / f.size.y;
    const toTarget = new THREE.Vector3(cu, cy - ((f.insetBottom - f.insetTop) / 2) * worldPerPx, 0);
    const toPos = toTarget.clone().add(dir.clone().multiplyScalar(dist));
    if (!animate || this.instant) {
      this.controls.target.copy(toTarget);
      this.camera.position.copy(toPos);
      this.controls.update();
      return;
    }
    this.tween = {
      t: 0,
      dur: 0.95,
      fromPos: this.camera.position.clone(),
      toPos,
      fromTarget: this.controls.target.clone(),
      toTarget,
    };
  }

  private updateTween(dt: number) {
    const tw = this.tween;
    if (!tw) return;
    tw.t = Math.min(1, tw.t + dt / tw.dur);
    const e = tw.t < 0.5 ? 4 * tw.t ** 3 : 1 - (-2 * tw.t + 2) ** 3 / 2;
    this.camera.position.lerpVectors(tw.fromPos, tw.toPos, e);
    this.controls.target.lerpVectors(tw.fromTarget, tw.toTarget, e);
    if (tw.t >= 1) this.tween = null;
  }

  /** 확대·축소에 맞춰 화면 가운데 노드를 저절로 펼치고 접는다 */
  private autoFocus() {
    if (this.tween || performance.now() < this.quietUntil) return;
    const camDir = this.camera.getWorldDirection(new THREE.Vector3());
    const depthTo = (u: number) => Math.max(0.5, new THREE.Vector3(u, 0, 0).sub(this.camera.position).dot(camDir));
    const ndcX = (u: number) => new THREE.Vector3(u, 0, 0).project(this.camera).x;
    const fr = this.free();
    const viewW = (u: number) => this.viewH(depthTo(u)) * this.camera.aspect * (fr.usableW / fr.size.x);

    const f = this.focusNode;
    if (f) {
      const b = this.layout.boxes.get(f.id);
      const opened = this.openDist.get(f.id);
      if (b && opened) {
        const center = new THREE.Vector3(b.u + this.shift, 0, 0);
        if (this.camera.position.distanceTo(center) > opened * 1.5) {
          // 지금 화면 가운데에 있는 판이 제자리에 머물도록 기준으로 삼는다
          let keep: TNode = f;
          let best = Math.abs(ndcX(center.x));
          for (const o of this.layout.boxes.values()) {
            if (o.mode === 'none' || o.node.id.startsWith(f.id + '/')) continue;
            const dx = Math.abs(ndcX(o.u + this.shift));
            if (dx < best) {
              best = dx;
              keep = o.node;
            }
          }
          this.setFocus(this.nearestContainer(f), false, keep);
          return;
        }
      }
    }
    for (const b of this.layout.boxes.values()) {
      if (b.mode !== 'slab' || b.node.kind !== 'container') continue;
      const u = b.u + this.shift;
      const a = ndcX(u - b.len / 2);
      const z = ndcX(u + b.len / 2);
      if (!(Math.min(a, z) <= 0.04 && Math.max(a, z) >= -0.04)) continue;
      if (expandedLength(b.node, this.expanded) / viewW(u) > 0.5) {
        this.setFocus(b.node, false);
        return;
      }
    }
  }

  /* ───────── 입력 ───────── */

  private pick(ev: PointerEvent): TNode | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const p = new THREE.Vector2(
      ((ev.clientX - rect.left) / rect.width) * 2 - 1,
      -((ev.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(p, this.camera);
    const objs: THREE.Object3D[] = [];
    for (const v of this.visuals.values()) if (v.mode === 'slab' && v.alive && v.op > 0.3) objs.push(v.obj);
    const hit = this.raycaster.intersectObjects(objs, true)[0];
    if (!hit) return null;
    const v = this.visuals.get(hit.object.userData.visual as string);
    return v ? v.node : null;
  }

  private onPointerDown = (ev: PointerEvent) => {
    this.down = { x: ev.clientX, y: ev.clientY };
  };

  private onPointerUp = (ev: PointerEvent) => {
    const d = this.down;
    this.down = null;
    if (!d || Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 6) return;
    const node = this.pick(ev);
    const now = performance.now();
    const double = now - this.lastTap < 330 && node !== null && node === this.selected;
    this.lastTap = now;
    this.select(node);
    if (double && node) this.setFocus(node, true);
  };

  private onPointerMove = (ev: PointerEvent) => {
    if (ev.pointerType !== 'mouse' || ev.buttons) return;
    const node = this.pick(ev);
    this.hover = node;
    this.renderer.domElement.style.cursor = node ? 'pointer' : 'grab';
  };

  private onPointerLeave = () => {
    this.hover = null;
  };

  /* ───────── 이름표 ───────── */

  private screen(x: number, y: number, z: number, out: THREE.Vector3) {
    out.set(x, y, z).project(this.camera);
    const size = this.renderer.getSize(new THREE.Vector2());
    out.x = (out.x * 0.5 + 0.5) * size.x;
    out.y = (-out.y * 0.5 + 0.5) * size.y;
    return out;
  }

  private updateLabels() {
    const size = this.renderer.getSize(new THREE.Vector2());
    const tmp = new THREE.Vector3();
    const zf = this.camera.position.z >= 0 ? 1 : -1;
    type Item = { v: Visual; x: number; y: number; pri: number };
    const items: Item[] = [];
    for (const v of this.visuals.values()) {
      if (!v.alive || v.op < 0.4) continue;
      const half = (v.mode === 'shell' ? v.len : v.t) / 2;
      const special = v.node === this.selected || v.node === this.hover;
      const topY = v.vy + (v.node.type === 'add' ? 0.36 : v.H / 2);
      const z = (zf * v.D) / 2;
      const a = this.screen(v.u - half, topY, z, tmp).x;
      const b = this.screen(v.u + half, topY, z, tmp).x;
      const px = Math.abs(b - a);
      if (v.node.type === 'add' && !special) continue;
      if (px < 7 && !special) continue;
      // 판 앞면의 글씨를 읽을 수 있을 만큼 크면 이름표는 생략한다
      if (v.mode === 'slab' && v.named && px >= 30 && !special) {
        const toCam = tmp.set(v.u, v.vy, 0).sub(this.camera.position).normalize();
        if (Math.abs(toCam.z) > 0.4) continue;
      }
      const ax = v.mode === 'shell' ? v.u - half + 0.15 : v.u;
      this.screen(ax, topY, z, tmp);
      if (tmp.z > 1 || tmp.y < 74 || tmp.y > size.y - 20 || tmp.x < 4 || tmp.x > size.x - 10) continue;
      const pri = (special ? 1e6 : 0) + (v.mode === 'shell' ? 1e5 : 0) + px;
      items.push({ v, x: tmp.x, y: tmp.y, pri });
    }
    items.sort((p, q) => q.pri - p.pri);
    const placed: { x: number; y: number }[] = [];
    const shown = new Set<string>();
    for (const it of items) {
      if (placed.some((p) => Math.abs(p.x - it.x) < 21 && Math.abs(p.y - it.y) < 46)) continue;
      placed.push(it);
      shown.add(it.v.key);
      let el = this.labelEls.get(it.v.key);
      if (!el) {
        const btn = document.createElement('button');
        btn.type = 'button';
        el = btn;
        el.className = 'lbl' + (it.v.mode === 'shell' ? ' lbl-shell' : '');
        el.textContent = it.v.node.label;
        if (it.v.node.kind === 'container' && it.v.mode === 'slab') el.classList.add('lbl-more');
        const node = it.v.node;
        el.addEventListener('click', () => this.select(node));
        el.addEventListener('dblclick', () => this.setFocus(node, true));
        this.labelLayer.appendChild(el);
        this.labelEls.set(it.v.key, el);
      }
      el.style.transform = `translate(${Math.round(it.x)}px, ${Math.round(it.y - 3)}px) translateY(-100%) rotate(-36deg)`;
      el.classList.toggle('is-on', it.v.node === this.selected);
    }
    for (const [key, el] of this.labelEls) {
      if (shown.has(key)) el.hidden = false;
      else if (this.visuals.has(key)) el.hidden = true;
      else {
        el.remove();
        this.labelEls.delete(key);
      }
    }

    // 반복 묶음과 순환 구간 표시: 아래쪽 괄호 + "블록 ×12"
    const live = new Set<string>();
    walk(this.root, (n) => {
      if ((n.role !== 'repeat' && n.role !== 'loop') || (n.role === 'repeat' && n.children.length < 2)) return;
      const a = this.edgeVisual(n, false);
      const z = this.edgeVisual(n, true);
      if (!a || !z || !a.alive || !z.alive) return;
      const half = (v: Visual) => (v.mode === 'shell' ? v.len : v.t) / 2;
      const drop = n.role === 'loop' ? 0.95 : 0;
      const zz = n.role === 'loop' ? a.D / 2 + 0.3 : (zf * a.D) / 2;
      const p0 = this.screen(a.u - half(a), a.vy - a.H / 2 - drop, zz, tmp).clone();
      const p1 = this.screen(z.u + half(z), z.vy - z.H / 2 - drop, zz, tmp).clone();
      const x0 = Math.min(p0.x, p1.x);
      const x1 = Math.max(p0.x, p1.x);
      const y = Math.max(p0.y, p1.y) + 7;
      if (x1 - x0 < 64 || y > size.y - 14 || y < 80 || p0.z > 1 || p1.z > 1) return;
      live.add(n.id);
      let el = this.bracketEls.get(n.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'bracket' + (n.role === 'loop' ? ' bracket-loop' : '');
        const s = document.createElement('span');
        s.textContent =
          n.role !== 'loop'
            ? `${n.label} ×${n.children.length}`
            : n.spec.recurrent
              ? L(`${n.label} · 토큰마다 한 번씩, 같은 가중치로`, `${n.label} · once per token, same weights`)
              : L(
                  `${n.label} · 같은 가중치로 ${n.spec.count ?? 2}번 통과`,
                  `${n.label} · ${n.spec.count ?? 2} passes, same weights`,
                );
        el.appendChild(s);
        this.labelLayer.appendChild(el);
        this.bracketEls.set(n.id, el);
      }
      el.style.transform = `translate(${Math.round(x0)}px, ${Math.round(y)}px)`;
      el.style.width = `${Math.round(x1 - x0)}px`;
    });
    // 갈래 이름과 연결 화살표 설명
    const tag = (id: string, text: string, x: number, y: number, cls: string, how: string) => {
      if (x < 4 || x > size.x - 4 || y < 74 || y > size.y - 14) return;
      live.add(id);
      let el = this.bracketEls.get(id);
      if (!el) {
        el = document.createElement('div');
        el.className = cls;
        el.textContent = text;
        this.labelLayer.appendChild(el);
        this.bracketEls.set(id, el);
      }
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) ${how}`;
    };
    walk(this.root, (n) => {
      if (n.role !== 'lane') return;
      const a = this.edgeVisual(n, false);
      if (!a || !a.alive) return;
      const half = (a.mode === 'shell' ? a.len : a.t) / 2;
      const p = this.screen(a.u - half - (n.cdepth > 0 ? 0.38 : 1.05), a.vy, 0, tmp);
      if (p.z < 1) tag(`lane:${n.id}`, n.label, p.x, p.y, 'lane-lbl', 'translate(-100%, -50%)');
    });
    for (const [id, L] of this.modelLinkObjs) {
      if (!L.label) continue;
      const p = this.screen(L.mid.x, L.mid.y, L.mid.z, tmp);
      if (p.z < 1) tag(id, L.label, p.x, p.y - (L.side ? 0 : 6), 'link-lbl', L.side ? 'translate(8px, -50%)' : 'translate(-50%, -100%)');
    }
    for (const [id, el] of this.bracketEls) {
      if (live.has(id)) continue;
      el.remove();
      this.bracketEls.delete(id);
    }
  }

  /* ───────── 프레임 ───────── */

  private resize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private tick = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.frame++;
    this.updateTween(dt);
    this.controls.update();
    this.camera.updateMatrixWorld();
    this.updateVisuals(dt);
    this.onTick?.(dt);
    if (this.frame % 8 === 0) this.autoFocus();
    this.updateLabels();
    this.composer.render();
  };
}

/** 꺾이는 곳을 둥글린 경로 */
function roundedPath(pts: THREE.Vector3[], radius: number): THREE.CurvePath<THREE.Vector3> {
  const path = new THREE.CurvePath<THREE.Vector3>();
  let cur = pts[0].clone();
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    if (i === pts.length - 1) {
      path.add(new THREE.LineCurve3(cur, p.clone()));
      break;
    }
    const next = pts[i + 1];
    const r = Math.min(radius, cur.distanceTo(p) / 2, p.distanceTo(next) / 2);
    const before = p.clone().add(cur.clone().sub(p).normalize().multiplyScalar(r));
    const after = p.clone().add(next.clone().sub(p).normalize().multiplyScalar(r));
    path.add(new THREE.LineCurve3(cur, before));
    path.add(new THREE.QuadraticBezierCurve3(before, p.clone(), after));
    cur = after;
  }
  return path;
}
