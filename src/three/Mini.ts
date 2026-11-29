import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { ModelSpec } from '../spec/schema';
import { buildTree, computeLayout } from '../layout/layout';
import { buildSlab } from './slabs';

interface Item {
  el: HTMLElement;
  pivot: THREE.Group;
  length: number;
  height: number;
  mats: THREE.Material[];
  hover: boolean;
  phase: number;
}

/** 갤러리 카드마다 회전하는 모델 미니어처를 한 캔버스에 나눠 그린다 */
export class MiniGallery {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(24, 1, 0.1, 400);
  private items: Item[] = [];
  private raf = 0;
  private last = 0;
  private still: boolean;
  private disposed = false;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.setClearColor(0x000000, 0);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.32;
    pmrem.dispose();
    const key = new THREE.DirectionalLight(0xfff1dc, 1.3);
    key.position.set(-6, 14, 10);
    const rim = new THREE.DirectionalLight(0x86a8ff, 0.9);
    rim.position.set(8, 4, -10);
    this.scene.add(key, rim);
    this.still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  setItems(entries: { el: HTMLElement; model: ModelSpec }[]) {
    for (const it of this.items) it.mats.forEach((m) => m.dispose());
    this.items = entries.map(({ el, model }, idx) => {
      const root = buildTree(model);
      const layout = computeLayout(root, new Set());
      const group = new THREE.Group();
      const mats: THREE.Material[] = [];
      let height = 0;
      for (const b of layout.boxes.values()) {
        if (b.mode !== 'slab') continue;
        const slab = buildSlab(b.node, b.len, b.H, b.D, false);
        slab.obj.position.x = b.u - layout.length / 2;
        slab.obj.position.y = b.v;
        slab.mats.forEach((m) => {
          m.transparent = false;
        });
        mats.push(...slab.mats);
        group.add(slab.obj);
        height = Math.max(height, 2 * (Math.abs(b.v) + b.H / 2));
      }
      const pivot = new THREE.Group();
      pivot.add(group);
      const item: Item = { el, pivot, length: layout.length, height, mats, hover: false, phase: idx * 1.7 };
      // 같은 카드에 목록을 여러 번 걸 수 있으므로 덮어쓰는 방식으로 건다
      el.onpointerenter = () => (item.hover = true);
      el.onpointerleave = () => (item.hover = false);
      return item;
    });
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    for (const it of this.items) it.mats.forEach((m) => m.dispose());
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  private tick = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const cw = this.canvas.clientWidth;
    const ch = this.canvas.clientHeight;
    if (!cw || !ch) return;
    const size = this.renderer.getSize(new THREE.Vector2());
    if (size.x !== cw || size.y !== ch) this.renderer.setSize(cw, ch, false);
    const base = this.canvas.getBoundingClientRect();
    this.renderer.setScissorTest(false);
    this.renderer.clear();
    this.renderer.setScissorTest(true);
    for (const it of this.items) {
      // 긴 막대 모양이라 한 바퀴 돌리지 않고 좌우로 천천히 흔든다
      if (!this.still) it.phase += dt * (it.hover ? 1.5 : 0.45);
      it.pivot.rotation.y = 0.5 + Math.sin(it.phase) * 0.42;
      const r = it.el.getBoundingClientRect();
      if (r.bottom < base.top || r.top > base.bottom || r.width < 2 || r.height < 2) continue;
      const x = r.left - base.left;
      const y = base.bottom - r.bottom;
      this.renderer.setViewport(x, y, r.width, r.height);
      this.renderer.setScissor(x, y, r.width, r.height);
      this.camera.aspect = r.width / r.height;
      const t = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
      const dist = Math.max((it.length * 1.08) / (2 * t * this.camera.aspect), (it.height * 1.6) / (2 * t)) + it.length * 0.22 + 2;
      this.camera.position.set(0, dist * 0.2, dist);
      this.camera.lookAt(0, 0, 0);
      this.camera.updateProjectionMatrix();
      this.scene.add(it.pivot);
      this.renderer.render(this.scene, this.camera);
      this.scene.remove(it.pivot);
    }
  };
}
