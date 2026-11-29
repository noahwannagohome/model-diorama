import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { bandsOf, type TNode } from '../layout/layout';
import { colorOf, dimsOf, hasWeights } from '../spec/registry';

/**
 * 좌표: 흐름은 +X. 판은 X 방향 두께 t, Y로 서 있고(H), Z로 깊다(D).
 * 가중치가 있는 층은 앞면(+Z)과 옆면을 숫자 칸이 깔린 행렬로 그린다.
 * 칸의 밝기는 화면용으로 만든 값이며 실제 가중치가 아니다.
 */

const geoCache = new Map<string, THREE.BufferGeometry>();

export function roundedBox(x: number, y: number, z: number): THREE.BufferGeometry {
  const key = `${x.toFixed(3)}|${y.toFixed(3)}|${z.toFixed(3)}`;
  let g = geoCache.get(key);
  if (!g) {
    const r = Math.min(0.08, x * 0.42, y * 0.2, z * 0.2);
    g = new RoundedBoxGeometry(x, y, z, 3, r);
    geoCache.set(key, g);
  }
  return g;
}

export function slabMaterial(color: string): THREE.MeshPhysicalMaterial {
  const c = new THREE.Color(color);
  return new THREE.MeshPhysicalMaterial({
    color: c,
    roughness: 0.46,
    metalness: 0.04,
    clearcoat: 0.3,
    clearcoatRoughness: 0.4,
    emissive: c,
    emissiveIntensity: 0.05,
    transparent: true,
    opacity: 1,
  });
}

/* ───── 면 그림: 행렬 칸 + 이름 ───── */

const PX = 120;
const CELL = 0.16;
const BG = '#090c13';
const texCache = new Map<string, THREE.CanvasTexture>();

export function clearFaceTextures() {
  for (const t of texCache.values()) t.dispose();
  texCache.clear();
}

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface FaceOpts {
  w: number;
  h: number;
  /** 가로 방향으로 나눈 색 구역 (합이 1) */
  bands: { color: string; frac: number }[];
  matrix: boolean;
  seed: number;
  text?: string;
  sub?: string;
  upright?: boolean;
}

function faceTexture(o: FaceOpts): THREE.CanvasTexture {
  const key = [o.w.toFixed(2), o.h.toFixed(2), o.bands.map((b) => b.color + b.frac.toFixed(2)).join(','), o.matrix, o.seed, o.text, o.sub, o.upright].join('|');
  const hit = texCache.get(key);
  if (hit) return hit;
  const cw = Math.max(8, Math.round(o.w * PX));
  const ch = Math.max(8, Math.round(o.h * PX));
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const g = c.getContext('2d')!;

  if (o.matrix) {
    g.fillStyle = BG;
    g.fillRect(0, 0, cw, ch);
    const rand = rng(o.seed * 7919 + 13);
    const dark = new THREE.Color(BG);
    const white = new THREE.Color('#ffffff');
    const tmp = new THREE.Color();
    const rows = Math.max(2, Math.round(o.h / CELL));
    const rh = ch / rows;
    let x0 = 0;
    for (const band of o.bands) {
      const bw = band.frac * cw;
      const cols = Math.max(1, Math.round((band.frac * o.w) / CELL));
      const cwid = bw / cols;
      const base = new THREE.Color(band.color);
      for (let r = 0; r < rows; r++)
        for (let q = 0; q < cols; q++) {
          const v = rand() + rand() - 1;
          if (v >= 0) tmp.copy(base).lerp(white, v * 0.55);
          else tmp.copy(base).lerp(dark, -v * 0.78);
          g.fillStyle = `#${tmp.getHexString()}`;
          g.fillRect(x0 + q * cwid + 1, r * rh + 1, Math.max(1, cwid - 2), Math.max(1, rh - 2));
        }
      x0 += bw;
    }
  }

  if (o.text) {
    const family = "'IBM Plex Sans KR', 'Apple SD Gothic Neo', 'Malgun Gothic', system-ui, sans-serif";
    const across = o.upright ? ch : cw;
    const along = (o.upright ? cw : ch) * 0.9;
    let size = Math.min(across * 0.5, 40);
    const measure = () => {
      g.font = `600 ${size}px ${family}`;
      const a = g.measureText(o.text!).width;
      g.font = `500 ${size * 0.62}px ${family}`;
      const b = o.sub ? g.measureText(o.sub).width + size * 0.6 : 0;
      return { a, b };
    };
    let m = measure();
    if (m.a + m.b > along) {
      size *= along / (m.a + m.b);
      m = measure();
    }
    g.save();
    g.translate(cw / 2, ch / 2);
    if (!o.upright) g.rotate(-Math.PI / 2);
    const total = m.a + m.b;
    let ink = 'rgba(255,255,255,0.96)';
    if (o.matrix) {
      g.fillStyle = 'rgba(6,8,13,0.74)';
      const pad = size * 0.5;
      g.fillRect(-total / 2 - pad, -size * 0.82, total + pad * 2, size * 1.64);
    } else {
      const col = new THREE.Color(o.bands[0].color);
      const lum = 0.2126 * col.r + 0.7152 * col.g + 0.0722 * col.b;
      if (lum > 0.22) ink = 'rgba(12,16,26,0.88)';
    }
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillStyle = ink;
    g.font = `600 ${size}px ${family}`;
    g.fillText(o.text, -total / 2, 0);
    if (o.sub) {
      g.globalAlpha = 0.78;
      g.font = `500 ${size * 0.62}px ${family}`;
      g.fillText(o.sub, -total / 2 + m.a + size * 0.6, size * 0.04);
    }
    g.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  texCache.set(key, tex);
  return tex;
}

const PLANE = new THREE.PlaneGeometry(1, 1);

function planeMat(o: FaceOpts) {
  return new THREE.MeshBasicMaterial({ map: faceTexture(o), transparent: true, depthWrite: false });
}

/** 앞뒤 면(±Z)에 같은 그림을 붙인다 */
function addFront(group: THREE.Group, mat: THREE.Material, w: number, h: number, z: number) {
  for (const side of [1, -1]) {
    const m = new THREE.Mesh(PLANE, mat);
    m.scale.set(w, h, 1);
    m.position.z = side * (z + 0.006);
    if (side < 0) m.rotation.y = Math.PI;
    m.renderOrder = 2;
    group.add(m);
  }
}

/** 옆면(±X)에 행렬을 붙인다 */
function addSides(group: THREE.Group, mat: THREE.Material, d: number, h: number, x: number) {
  for (const side of [1, -1]) {
    const m = new THREE.Mesh(PLANE, mat);
    m.scale.set(d, h, 1);
    m.position.x = side * (x + 0.006);
    m.rotation.y = (side * Math.PI) / 2;
    m.renderOrder = 2;
    group.add(m);
  }
}

export interface SlabObject {
  obj: THREE.Object3D;
  mats: THREE.MeshPhysicalMaterial[];
  faceMats: THREE.MeshBasicMaterial[];
  /** 앞면에 이름이 새겨져 있는가 */
  named: boolean;
}

/** 노드 하나를 접힌 상태(판)로 그린 물체. labels=false면 면 그림을 생략한다(미니어처용). */
export function buildSlab(node: TNode, t: number, H: number, D: number, labels = true): SlabObject {
  const group = new THREE.Group();
  const mats: THREE.MeshPhysicalMaterial[] = [];
  const faceMats: THREE.MeshBasicMaterial[] = [];
  const seed = hash(node.id) % 5;
  const matrix = hasWeights(node.type);

  // 잔차 더하기: 구조도의 ⊕
  if (node.type === 'add') {
    const r = Math.min(0.3, t * 0.5);
    const mat = slabMaterial('#eef2fa');
    mats.push(mat);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.16, 32), mat);
    disc.rotation.x = Math.PI / 2;
    group.add(disc);
    if (labels) {
      const fm = planeMat({ w: r * 1.7, h: r * 1.7, bands: [{ color: '#eef2fa', frac: 1 }], matrix: false, seed: 0, text: '+', upright: true });
      faceMats.push(fm);
      addFront(group, fm, r * 1.7, r * 1.7, 0.08);
    }
    return { obj: group, mats, faceMats, named: false };
  }

  // 어텐션 헤드·전문가: 같은 행렬 여러 장을 깊이 방향으로 겹친다 (많으면 24장까지만 그림)
  if (node.type === 'heads' || node.type === 'experts' || node.type === 'gates') {
    const n = Math.max(1, Math.min(24, Number(node.spec.count) || 1));
    const cell = D / n;
    const gap = Math.min(0.1, cell * 0.3);
    const color = colorOf(node.type);
    const mat = slabMaterial(color);
    mats.push(mat);
    const geo = roundedBox(t, H, cell - gap);
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.z = -D / 2 + cell * (i + 0.5);
      group.add(m);
    }
    if (labels) {
      const fm = planeMat({ w: t, h: H, bands: [{ color, frac: 1 }], matrix: true, seed, text: node.label });
      faceMats.push(fm);
      addFront(group, fm, t, H, D / 2 - gap / 2);
    }
    return { obj: group, mats, faceMats, named: labels };
  }

  // 블록: 안쪽 구성을 색 띠로 보여준다
  const bands = node.type === 'block' || node.type === 'group' ? bandsOf(node) : [];
  if (bands.length >= 2) {
    const total = bands.reduce((s, b) => s + b.t, 0);
    const seam = Math.min(0.02, t * 0.02);
    let x = -t / 2;
    for (const b of bands) {
      const bt = (t * b.t) / total;
      const mat = slabMaterial(b.color);
      mats.push(mat);
      const m = new THREE.Mesh(roundedBox(Math.max(0.02, bt - seam), H, D), mat);
      m.position.x = x + bt / 2;
      x += bt;
      group.add(m);
    }
    if (labels) {
      const fm = planeMat({ w: t, h: H, bands: bands.map((b) => ({ color: b.color, frac: b.t / total })), matrix: true, seed });
      faceMats.push(fm);
      addFront(group, fm, t, H, D / 2);
    }
    return { obj: group, mats, faceMats, named: false };
  }

  const color = bands.length === 1 ? bands[0].color : colorOf(node.type);
  const mat = slabMaterial(color);
  mats.push(mat);
  group.add(new THREE.Mesh(roundedBox(t, H, D), mat));
  if (labels) {
    const one = [{ color, frac: 1 }];
    const fm = planeMat({ w: t, h: H, bands: one, matrix, seed, text: node.label, sub: dimsOf(node.spec) });
    faceMats.push(fm);
    addFront(group, fm, t, H, D / 2);
    if (matrix) {
      const sm = planeMat({ w: D, h: H, bands: one, matrix: true, seed: (seed + 1) % 3 });
      faceMats.push(sm);
      addSides(group, sm, D, H, t / 2);
    }
  }
  return { obj: group, mats, faceMats, named: labels };
}

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UNIT_EDGES = new THREE.EdgesGeometry(UNIT_BOX);

export interface ShellObject {
  obj: THREE.Object3D;
  line: THREE.LineBasicMaterial;
  face: THREE.MeshBasicMaterial;
}

/** 펼친 container의 유리 껍데기 (크기는 scale로 조절) */
export function buildShell(color: string): ShellObject {
  const c = new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.35);
  const line = new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0 });
  const face = new THREE.MeshBasicMaterial({
    color: c,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.BackSide,
  });
  const group = new THREE.Group();
  group.add(new THREE.LineSegments(UNIT_EDGES, line));
  group.add(new THREE.Mesh(UNIT_BOX, face));
  return { obj: group, line, face };
}
