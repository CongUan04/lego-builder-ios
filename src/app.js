import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { StatusBar } from '@capacitor/status-bar';

// Configure iOS Fullscreen StatusBar & prevent WKWebView rubber-band page scroll
if (Capacitor.isNativePlatform()) {
  StatusBar.hide().catch(() => {});
}
document.addEventListener('touchmove', (e) => {
  const scrollable = e.target.closest('.brick-scroll, .color-scroll, .mobile-menu-body, .modal-body, #device-saves-list');
  if (!scrollable) e.preventDefault();
}, { passive: false });

// =========================================================================
// 1. CONSTANTS & LEGO SCALE
// =========================================================================
const STUD = 1.0;       // 8.0 mm
const PLATE_H = 0.4;    // 3.2 mm (1 brick = 3 plates = 1.2)
const BRICK_H = 1.2;    // 3 * PLATE_H
const STUD_R = 0.30;    // 2.4 mm radius
const STUD_H = 0.21;    // 1.68 mm height
const GAP = 0.012;      // realistic micro tolerance gap per side
const WALL = 0.15;      // hollow shell wall thickness
const STUD_SEGS = 14;
const ROUND_SEGS = 22;

// =========================================================================
// 2. COLOR PALETTE & MATERIALS (4 GROUPS)
// =========================================================================
const COLOR_GROUPS = [
  { id: 'solid', label: 'Màu đục chuẩn (Solid)' },
  { id: 'transparent', label: 'Trong suốt (Transparent)' },
  { id: 'metallic', label: 'Ánh kim (Metallic)' },
  { id: 'glow', label: 'Phát sáng (Glow / Neon)' }
];

const COLORS = [
  // Solid
  { id: 's_red', name: 'Đỏ tươi', hex: '#d9261c', group: 'solid' },
  { id: 's_blue', name: 'Xanh dương', hex: '#1458c4', group: 'solid' },
  { id: 's_yellow', name: 'Vàng rực', hex: '#f7c914', group: 'solid' },
  { id: 's_green', name: 'Xanh lá', hex: '#1d8a3c', group: 'solid' },
  { id: 's_orange', name: 'Cam tươi', hex: '#f46d16', group: 'solid' },
  { id: 's_white', name: 'Trắng tinh', hex: '#f4f6f8', group: 'solid' },
  { id: 's_lgray', name: 'Xám nhạt', hex: '#9ca3af', group: 'solid' },
  { id: 's_dgray', name: 'Xám đậm', hex: '#4b5563', group: 'solid' },
  { id: 's_black', name: 'Đen tuyền', hex: '#1e2229', group: 'solid' },
  { id: 's_dred', name: 'Đỏ đô', hex: '#7f1d1d', group: 'solid' },
  { id: 's_azur', name: 'Xanh ngọc', hex: '#0296c7', group: 'solid' },
  { id: 's_lime', name: 'Xanh chanh', hex: '#84cc16', group: 'solid' },
  { id: 's_tan', name: 'Vàng cát', hex: '#d9c394', group: 'solid' },
  { id: 's_brown', name: 'Nâu gỗ', hex: '#6c3c22', group: 'solid' },
  { id: 's_magenta', name: 'Hồng cánh sen', hex: '#c02678', group: 'solid' },
  { id: 's_purple', name: 'Tím hoàng gia', hex: '#6d28d9', group: 'solid' },
  { id: 's_sky', name: 'Xanh da trời', hex: '#60a5fa', group: 'solid' },
  { id: 's_olive', name: 'Xanh ô liu', hex: '#657143', group: 'solid' },
  { id: 's_peach', name: 'Da sáng', hex: '#f6be9a', group: 'solid' },
  { id: 's_pink', name: 'Hồng phấn', hex: '#f472b6', group: 'solid' },
  { id: 's_dblue', name: 'Xanh hải quân', hex: '#1e3a8a', group: 'solid' },
  { id: 's_dgreen', name: 'Xanh rêu đậm', hex: '#14532d', group: 'solid' },

  // Transparent
  { id: 't_clear', name: 'Kính trong suốt', hex: '#e2f1ff', group: 'transparent' },
  { id: 't_blue', name: 'Kính xanh băng', hex: '#38bdf8', group: 'transparent' },
  { id: 't_red', name: 'Kính đỏ ruby', hex: '#ef4444', group: 'transparent' },
  { id: 't_yellow', name: 'Kính vàng nắng', hex: '#facc15', group: 'transparent' },
  { id: 't_green', name: 'Kính lục bảo', hex: '#22c55e', group: 'transparent' },
  { id: 't_orange', name: 'Kính cam hổ phách', hex: '#fb923c', group: 'transparent' },
  { id: 't_purple', name: 'Kính tím thạch anh', hex: '#a855f7', group: 'transparent' },
  { id: 't_smoke', name: 'Kính khói xám', hex: '#64748b', group: 'transparent' },

  // Metallic
  { id: 'm_gold', name: 'Vàng ánh kim', hex: '#f5b727', group: 'metallic' },
  { id: 'm_silver', name: 'Bạc sáng', hex: '#cbd5e1', group: 'metallic' },
  { id: 'm_copper', name: 'Đồng đỏ', hex: '#c86d44', group: 'metallic' },
  { id: 'm_titanium', name: 'Titan xám thép', hex: '#6e7b8b', group: 'metallic' },
  { id: 'm_blue', name: 'Xanh kim loại', hex: '#2563eb', group: 'metallic' },
  { id: 'm_rose', name: 'Vàng hồng', hex: '#e08d93', group: 'metallic' },

  // Glow / Neon
  { id: 'g_mint', name: 'Dạ quang xanh ngọc', hex: '#5eead4', group: 'glow' },
  { id: 'g_cyan', name: 'Neon xanh lơ', hex: '#00f0ff', group: 'glow' },
  { id: 'g_lime', name: 'Neon xanh lá', hex: '#a3ff12', group: 'glow' },
  { id: 'g_pink', name: 'Neon hồng rực', hex: '#ff38b8', group: 'glow' },
  { id: 'g_amber', name: 'Neon cam dung nham', hex: '#ff7b00', group: 'glow' },
  { id: 'g_violet', name: 'Neon tím điện', hex: '#a855ff', group: 'glow' }
];

const COLOR_MAP = new Map(COLORS.map(c => [c.id, c]));
const materialCache = new Map();

const WINDOW_GLASS_MAT = new THREE.MeshPhysicalMaterial({
  color: 0xbae6fd,
  roughness: 0.06,
  metalness: 0.05,
  transparent: true,
  opacity: 0.56,
  clearcoat: 0.9,
  clearcoatRoughness: 0.06,
  depthWrite: true
});

const RUBBER_TIRE_MAT = new THREE.MeshStandardMaterial({
  color: 0x1e2024,
  roughness: 0.85,
  metalness: 0.02
});

function getMaterial(colorId) {
  if (materialCache.has(colorId)) return materialCache.get(colorId);
  const spec = COLOR_MAP.get(colorId) || COLORS[0];
  let mat;
  if (spec.group === 'transparent') {
    mat = new THREE.MeshPhysicalMaterial({
      color: spec.hex,
      roughness: 0.08,
      metalness: 0.04,
      transparent: true,
      opacity: 0.64,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
      depthWrite: true
    });
  } else if (spec.group === 'metallic') {
    mat = new THREE.MeshStandardMaterial({
      color: spec.hex,
      roughness: 0.24,
      metalness: 0.88
    });
  } else if (spec.group === 'glow') {
    mat = new THREE.MeshStandardMaterial({
      color: spec.hex,
      emissive: spec.hex,
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.05
    });
  } else {
    // Authentic ABS plastic
    mat = new THREE.MeshStandardMaterial({
      color: spec.hex,
      roughness: 0.22,
      metalness: 0.03
    });
  }
  mat.name = spec.id;
  materialCache.set(colorId, mat);
  return mat;
}

// =========================================================================
// 3. PROCEDURAL GEOMETRY HELPERS
// =========================================================================
function normalizeForMerge(geom) {
  const g = geom.index ? geom.toNonIndexed() : geom.clone();
  if (!g.hasAttribute('normal')) g.computeVertexNormals();
  if (!g.hasAttribute('uv')) {
    const count = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') {
      g.deleteAttribute(name);
    }
  }
  return g;
}

function mergeParts(parts) {
  // parts: [{ geom, matIndex }]
  const byMat = new Map();
  for (const p of parts) {
    const idx = p.matIndex || 0;
    if (!byMat.has(idx)) byMat.set(idx, []);
    byMat.get(idx).push(normalizeForMerge(p.geom));
    p.geom.dispose();
  }
  const indices = Array.from(byMat.keys()).sort((a, b) => a - b);
  if (indices.length === 1) {
    const merged = mergeGeometries(byMat.get(indices[0]), false);
    for (const g of byMat.get(indices[0])) g.dispose();
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    return { geometry: merged, multiMatIndices: null };
  }
  const groupGeoms = [];
  for (const idx of indices) {
    const sub = mergeGeometries(byMat.get(idx), false);
    for (const g of byMat.get(idx)) g.dispose();
    groupGeoms.push(sub);
  }
  const merged = mergeGeometries(groupGeoms, true);
  for (const g of groupGeoms) g.dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return { geometry: merged, multiMatIndices: indices };
}

function makeBox(w, h, d, cx = 0, cy = 0, cz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (cx || cy || cz) g.translate(cx, cy, cz);
  return g;
}

function makeStud(cx, baseY, cz) {
  const g = new THREE.CylinderGeometry(STUD_R, STUD_R, STUD_H, STUD_SEGS, 1, false);
  g.translate(cx, baseY + STUD_H * 0.5, cz);
  return g;
}

function makeSideStud(cx, cy, cz, dirX, dirZ) {
  const g = new THREE.CylinderGeometry(STUD_R, STUD_R, STUD_H, STUD_SEGS, 1, false);
  if (dirZ !== 0) {
    g.rotateX(dirZ > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
    g.translate(cx, cy, cz + dirZ * (STUD_H * 0.5));
  } else if (dirX !== 0) {
    g.rotateZ(dirX > 0 ? -Math.PI * 0.5 : Math.PI * 0.5);
    g.translate(cx + dirX * (STUD_H * 0.5), cy, cz);
  }
  return g;
}

function makeAntiStudTube(cx, bottomY, height, cz) {
  if (height <= 0.04) return null;
  // Thin hollow-look outer cylinder with small inner hole wall approximation
  const outer = new THREE.CylinderGeometry(0.405, 0.405, height, 12, 1, false);
  outer.translate(cx, bottomY + height * 0.5, cz);
  return outer;
}

function buildHollowRectShell(parts, w, d, H, withAntiStuds = true) {
  const aw = w * STUD - 2 * GAP;
  const ad = d * STUD - 2 * GAP;
  const ceilingT = Math.min(WALL, H * 0.45);
  const wallH = H - ceilingT;
  // Top ceiling slab
  parts.push({ geom: makeBox(aw, ceilingT, ad, 0, H - ceilingT * 0.5, 0), matIndex: 0 });
  if (wallH > 0.02) {
    const wt = Math.min(WALL, aw * 0.35, ad * 0.35);
    // Front / Back walls along X
    parts.push({ geom: makeBox(aw, wallH, wt, 0, wallH * 0.5, -ad * 0.5 + wt * 0.5), matIndex: 0 });
    parts.push({ geom: makeBox(aw, wallH, wt, 0, wallH * 0.5, ad * 0.5 - wt * 0.5), matIndex: 0 });
    const innerD = ad - 2 * wt;
    if (innerD > 0.02) {
      parts.push({ geom: makeBox(wt, wallH, innerD, -aw * 0.5 + wt * 0.5, wallH * 0.5, 0), matIndex: 0 });
      parts.push({ geom: makeBox(wt, wallH, innerD, aw * 0.5 - wt * 0.5, wallH * 0.5, 0), matIndex: 0 });
    }
    if (withAntiStuds && H >= PLATE_H - 0.05) {
      if (w >= 2 && d >= 2) {
        for (let ix = 0; ix < w - 1; ix++) {
          for (let iz = 0; iz < d - 1; iz++) {
            const tx = -w * 0.5 + ix + 1;
            const tz = -d * 0.5 + iz + 1;
            const tube = makeAntiStudTube(tx, 0, wallH, tz);
            if (tube) parts.push({ geom: tube, matIndex: 0 });
          }
        }
      } else if (w === 1 && d >= 2) {
        for (let iz = 0; iz < d - 1; iz++) {
          const tz = -d * 0.5 + iz + 1;
          parts.push({ geom: makeBox(aw - 2 * wt, wallH, 0.1, 0, wallH * 0.5, tz), matIndex: 0 });
        }
      } else if (d === 1 && w >= 2) {
        for (let ix = 0; ix < w - 1; ix++) {
          const tx = -w * 0.5 + ix + 1;
          parts.push({ geom: makeBox(0.1, wallH, ad - 2 * wt, tx, wallH * 0.5, 0), matIndex: 0 });
        }
      }
    }
  }
}

function addGridStuds(parts, w, d, topY, filterFn = null) {
  for (let ix = 0; ix < w; ix++) {
    for (let iz = 0; iz < d; iz++) {
      if (filterFn && !filterFn(ix, iz)) continue;
      const cx = -w * 0.5 + ix + 0.5;
      const cz = -d * 0.5 + iz + 0.5;
      parts.push({ geom: makeStud(cx, topY, cz), matIndex: 0 });
    }
  }
}

function buildFacetedPolyhedron(faces) {
  // Each face: array of 3 or 4 [x,y,z] vertices ordered CCW from outside
  const positions = [];
  const normals = [];
  const uvs = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const n = new THREE.Vector3();

  const pushTri = (p0, p1, p2) => {
    a.set(p0[0], p0[1], p0[2]);
    b.set(p1[0], p1[1], p1[2]);
    c.set(p2[0], p2[1], p2[2]);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    n.crossVectors(ab, ac).normalize();
    positions.push(...p0, ...p1, ...p2);
    normals.push(n.x, n.y, n.z, n.x, n.y, n.z, n.x, n.y, n.z);
    uvs.push(0, 0, 1, 0, 0, 1);
  };

  for (const face of faces) {
    if (face.length === 3) {
      pushTri(face[0], face[1], face[2]);
    } else if (face.length === 4) {
      pushTri(face[0], face[1], face[2]);
      pushTri(face[0], face[2], face[3]);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geom;
}

function extrudeSideProfileX(shape, widthX) {
  // Shape drawn in (z, y) 2D plane -> extruded along +X centered around 0
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: widthX,
    bevelEnabled: false,
    curveSegments: 16
  });
  // Extrude goes z_ext in [0..widthX]. RotateY(+PI/2) maps:
  // x' = z_ext, y' = y_2d, z' = -x_2d
  // So if shape x_2d = -z, then z' = z!
  geom.translate(0, 0, -widthX * 0.5);
  geom.rotateY(Math.PI * 0.5);
  return geom;
}

function extrudeSideProfileZ(shape, depthZ) {
  // Shape drawn in (x, y) 2D plane -> extruded along Z centered at 0
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: depthZ,
    bevelEnabled: false,
    curveSegments: 16
  });
  geom.translate(0, 0, -depthZ * 0.5);
  return geom;
}

function extrudeVerticalXZ(shape, heightY) {
  // Shape drawn in (x, -z) 2D plane -> extruded upward y in [0..heightY]
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: heightY,
    bevelEnabled: false,
    curveSegments: 16
  });
  geom.rotateX(-Math.PI * 0.5);
  return geom;
}

// =========================================================================
// 4. BRICK CATALOG DEFINITIONS (65+ BUILT-IN + CUSTOM GENERATOR)
// =========================================================================
const CATEGORIES = [
  { id: 'all', label: 'Tất cả' },
  { id: 'bricks', label: 'Cơ bản' },
  { id: 'plates', label: 'Tấm & Trơn' },
  { id: 'slopes', label: 'Vát & Dốc' },
  { id: 'rounds', label: 'Tròn & Vòm' },
  { id: 'wedges', label: 'Nêm & Cánh' },
  { id: 'special', label: 'Đặc biệt' },
  { id: 'custom', label: 'Tùy chỉnh' }
];

function stdBoxCollider(w, hPlates, d) {
  return [[-w * 0.5, 0, -d * 0.5, w * 0.5, hPlates * PLATE_H, d * 0.5]];
}

const BRICK_DEFS = [];
const BRICK_MAP = new Map();

function registerBrick(def) {
  if (!def.colliders) def.colliders = stdBoxCollider(def.w, def.hPlates, def.d);
  BRICK_DEFS.push(def);
  BRICK_MAP.set(def.id, def);
}

// --- 1. Cơ bản (Bricks) ---
const STD_BRICK_SIZES = [
  [1,1],[1,2],[1,3],[1,4],[1,6],[1,8],
  [2,2],[2,3],[2,4],[2,6],[2,8]
];
for (const [w, d] of STD_BRICK_SIZES) {
  registerBrick({
    id: `brick_${w}x${d}`,
    name: `Gạch ${w}×${d}`,
    category: 'bricks',
    kind: 'brick',
    w, d, hPlates: 3,
    hasTopStuds: true
  });
}
registerBrick({
  id: 'brick_corner_2x2',
  name: 'Gạch góc L 2×2',
  category: 'bricks',
  kind: 'corner_l',
  w: 2, d: 2, hPlates: 3,
  hasTopStuds: true,
  colliders: [
    [-1, 0, -1, 1, 3 * PLATE_H, 0],
    [-1, 0, 0, 0, 3 * PLATE_H, 1]
  ]
});

// --- 2. Tấm mỏng & Mặt phẳng (Plates & Tiles) ---
const PLATE_SIZES = [[1,1],[1,2],[1,4],[2,2],[2,4],[4,4],[6,6]];
for (const [w, d] of PLATE_SIZES) {
  registerBrick({
    id: `plate_${w}x${d}`,
    name: `Tấm ${w}×${d}`,
    category: 'plates',
    kind: 'plate',
    w, d, hPlates: 1,
    hasTopStuds: true
  });
}
const TILE_SIZES = [[1,1],[1,2],[1,4],[2,2],[2,4]];
for (const [w, d] of TILE_SIZES) {
  registerBrick({
    id: `tile_${w}x${d}`,
    name: `Mặt trơn ${w}×${d}`,
    category: 'plates',
    kind: 'tile',
    w, d, hPlates: 1,
    hasTopStuds: false
  });
}

// --- 3. Gạch vát & Mái dốc (Slopes) ---
registerBrick({ id: 'slope45_1x2', name: 'Vát 45° 1×2', category: 'slopes', kind: 'slope45', w: 1, d: 2, hPlates: 3, topRows: 1, hasTopStuds: true });
registerBrick({ id: 'slope45_2x2', name: 'Vát 45° 2×2', category: 'slopes', kind: 'slope45', w: 2, d: 2, hPlates: 3, topRows: 1, hasTopStuds: true });
registerBrick({ id: 'slope45_2x3', name: 'Vát 45° 2×3', category: 'slopes', kind: 'slope45', w: 2, d: 3, hPlates: 3, topRows: 2, hasTopStuds: true });
registerBrick({ id: 'slope33_1x3', name: 'Vát thấp 33° 1×3', category: 'slopes', kind: 'slope33', w: 1, d: 3, hPlates: 3, topRows: 1, hasTopStuds: true });
registerBrick({ id: 'slope33_2x3', name: 'Vát thấp 33° 2×3', category: 'slopes', kind: 'slope33', w: 2, d: 3, hPlates: 3, topRows: 1, hasTopStuds: true });
registerBrick({ id: 'slope_cheese_1x1', name: 'Vát nhỏ 1×1', category: 'slopes', kind: 'cheese', w: 1, d: 1, hPlates: 2, hasTopStuds: false });
registerBrick({ id: 'slope_curved_1x2', name: 'Vát cong 1×2', category: 'slopes', kind: 'curved_slope', w: 1, d: 2, hPlates: 2, hasTopStuds: false });
registerBrick({ id: 'slope_curved_2x2', name: 'Vát cong 2×2', category: 'slopes', kind: 'curved_slope', w: 2, d: 2, hPlates: 3, hasTopStuds: false });
registerBrick({ id: 'slope_inv_1x2', name: 'Vát ngược 1×2', category: 'slopes', kind: 'inv_slope', w: 1, d: 2, hPlates: 3, hasTopStuds: true });
registerBrick({ id: 'slope_inv_2x2', name: 'Vát ngược 2×2', category: 'slopes', kind: 'inv_slope', w: 2, d: 2, hPlates: 3, hasTopStuds: true });
registerBrick({ id: 'slope_corner_out_2x2', name: 'Góc vát ngoài 2×2', category: 'slopes', kind: 'corner_out', w: 2, d: 2, hPlates: 3, hasTopStuds: true });
registerBrick({ id: 'slope_corner_in_2x2', name: 'Góc vát trong 2×2', category: 'slopes', kind: 'corner_in', w: 2, d: 2, hPlates: 3, hasTopStuds: true });
registerBrick({ id: 'pyramid_1x1', name: 'Kim tự tháp 1×1', category: 'slopes', kind: 'pyramid', w: 1, d: 1, hPlates: 2, hasTopStuds: false });
registerBrick({ id: 'pyramid_2x2', name: 'Kim tự tháp 2×2', category: 'slopes', kind: 'pyramid', w: 2, d: 2, hPlates: 3, hasTopStuds: false });

// --- 4. Khối tròn & Đường cong (Rounds & Arches) ---
registerBrick({ id: 'cyl_1x1', name: 'Trụ tròn 1×1', category: 'rounds', kind: 'cylinder', w: 1, d: 1, hPlates: 3, hasTopStuds: true });
registerBrick({ id: 'cyl_2x2', name: 'Trụ tròn 2×2', category: 'rounds', kind: 'cylinder', w: 2, d: 2, hPlates: 3, hasTopStuds: true });
registerBrick({ id: 'round_plate_1x1', name: 'Tấm tròn 1×1', category: 'rounds', kind: 'cylinder', w: 1, d: 1, hPlates: 1, hasTopStuds: true });
registerBrick({ id: 'round_plate_2x2', name: 'Tấm tròn 2×2', category: 'rounds', kind: 'cylinder', w: 2, d: 2, hPlates: 1, hasTopStuds: true });
registerBrick({ id: 'cone_1x1', name: 'Nón cụt 1×1', category: 'rounds', kind: 'cone', w: 1, d: 1, hPlates: 3, hasTopStuds: true });
registerBrick({ id: 'cone_2x2', name: 'Nón cụt 2×2', category: 'rounds', kind: 'cone', w: 2, d: 2, hPlates: 3, hasTopStuds: true, centerStud: true });
registerBrick({ id: 'dome_2x2', name: 'Mái vòm 2×2', category: 'rounds', kind: 'dome', w: 2, d: 2, hPlates: 3, hasTopStuds: false });
registerBrick({
  id: 'arch_1x3', name: 'Vòm cổng 1×3', category: 'rounds', kind: 'arch',
  w: 3, d: 1, hPlates: 3, hasTopStuds: true,
  colliders: [
    [-1.5, 0, -0.5, -0.5, 2 * PLATE_H, 0.5],
    [0.5, 0, -0.5, 1.5, 2 * PLATE_H, 0.5],
    [-1.5, 2 * PLATE_H, -0.5, 1.5, 3 * PLATE_H, 0.5]
  ]
});
registerBrick({
  id: 'arch_1x4', name: 'Vòm cổng 1×4', category: 'rounds', kind: 'arch',
  w: 4, d: 1, hPlates: 3, hasTopStuds: true,
  colliders: [
    [-2.0, 0, -0.5, -1.0, 2 * PLATE_H, 0.5],
    [1.0, 0, -0.5, 2.0, 2 * PLATE_H, 0.5],
    [-2.0, 2 * PLATE_H, -0.5, 2.0, 3 * PLATE_H, 0.5]
  ]
});
registerBrick({
  id: 'arch_1x6', name: 'Vòm cổng 1×6', category: 'rounds', kind: 'arch',
  w: 6, d: 1, hPlates: 4, hasTopStuds: true,
  colliders: [
    [-3.0, 0, -0.5, -2.0, 3 * PLATE_H, 0.5],
    [2.0, 0, -0.5, 3.0, 3 * PLATE_H, 0.5],
    [-3.0, 3 * PLATE_H, -0.5, 3.0, 4 * PLATE_H, 0.5]
  ]
});

// --- 5. Nêm & Cánh (Wedges) ---
for (const [kindName, hPlates, prefix] of [['Tấm nêm', 1, 'wedge_plate'], ['Gạch nêm', 3, 'wedge_brick']]) {
  for (const d of [3, 4]) {
    for (const [side, sideLabel] of [['l', 'trái'], ['r', 'phải']]) {
      registerBrick({
        id: `${prefix}_${side}_2x${d}`,
        name: `${kindName} ${sideLabel} 2×${d}`,
        category: 'wedges',
        kind: 'wedge',
        side,
        w: 2, d, hPlates,
        hasTopStuds: true
      });
    }
  }
}

// --- 6. Chi tiết kiến trúc & Chức năng (Special) ---
registerBrick({
  id: 'window_1x2', name: 'Cửa sổ kính 1×2', category: 'special', kind: 'window',
  w: 2, d: 1, hPlates: 6, hasTopStuds: true, multiMaterial: 'glass'
});
registerBrick({
  id: 'window_1x4', name: 'Cửa sổ kính 1×4', category: 'special', kind: 'window',
  w: 4, d: 1, hPlates: 6, hasTopStuds: true, multiMaterial: 'glass'
});
registerBrick({
  id: 'door_frame_1x4', name: 'Khung cửa 1×4', category: 'special', kind: 'door_frame',
  w: 4, d: 1, hPlates: 9, hasTopStuds: true,
  colliders: [
    [-2.0, 0, -0.5, -1.0, 8 * PLATE_H, 0.5],
    [1.0, 0, -0.5, 2.0, 8 * PLATE_H, 0.5],
    [-2.0, 8 * PLATE_H, -0.5, 2.0, 9 * PLATE_H, 0.5]
  ]
});
registerBrick({
  id: 'fence_1x4', name: 'Hàng rào 1×4', category: 'special', kind: 'fence',
  w: 4, d: 1, hPlates: 3, hasTopStuds: true
});
registerBrick({
  id: 'stairs_2x4', name: 'Bậc thang 2×4', category: 'special', kind: 'stairs',
  w: 2, d: 4, hPlates: 4, hasTopStuds: true,
  colliders: [
    [-1, 0, 1, 1, 1 * PLATE_H, 2],
    [-1, 0, 0, 1, 2 * PLATE_H, 1],
    [-1, 0, -1, 1, 3 * PLATE_H, 0],
    [-1, 0, -2, 1, 4 * PLATE_H, -1]
  ]
});
registerBrick({
  id: 'wheel_1x2', name: 'Bánh xe kèm trục', category: 'special', kind: 'wheel_single',
  w: 2, d: 2, hPlates: 3, hasTopStuds: true, multiMaterial: 'tire'
});
registerBrick({
  id: 'wheel_axle_2x4', name: 'Cặp bánh xe 2×4', category: 'special', kind: 'wheel_axle',
  w: 4, d: 2, hPlates: 3, hasTopStuds: true, multiMaterial: 'tire'
});
registerBrick({
  id: 'snot_1x1', name: 'SNOT 1×1 (1 bên)', category: 'special', kind: 'snot',
  w: 1, d: 1, hPlates: 3, hasTopStuds: true,
  sideStuds: [{ normal: [0, 0, 1], facePos: [0, 0.6, 0.5] }]
});
registerBrick({
  id: 'snot_1x1_4', name: 'SNOT 1×1 (4 bên)', category: 'special', kind: 'snot4',
  w: 1, d: 1, hPlates: 3, hasTopStuds: true,
  sideStuds: [
    { normal: [0, 0, 1], facePos: [0, 0.6, 0.5] },
    { normal: [0, 0, -1], facePos: [0, 0.6, -0.5] },
    { normal: [1, 0, 0], facePos: [0.5, 0.6, 0] },
    { normal: [-1, 0, 0], facePos: [-0.5, 0.6, 0] }
  ]
});

// =========================================================================
// 5. PROCEDURAL BRICK GEOMETRY BUILDER + CACHE
// =========================================================================
const geometryCache = new Map();
const ghostEdgesCache = new Map();

function getBrickGeometry(def) {
  if (geometryCache.has(def.id)) return geometryCache.get(def.id);
  const result = buildBrickGeometry(def);
  geometryCache.set(def.id, result);
  return result;
}

function getGhostEdgesGeometry(def) {
  if (ghostEdgesCache.has(def.id)) return ghostEdgesCache.get(def.id);
  const { geometry } = getBrickGeometry(def);
  const edges = new THREE.EdgesGeometry(geometry, 28);
  ghostEdgesCache.set(def.id, edges);
  return edges;
}

function buildBrickGeometry(def) {
  const parts = [];
  const { w, d, hPlates, kind } = def;
  const H = hPlates * PLATE_H;
  const aw = w * STUD - 2 * GAP;
  const ad = d * STUD - 2 * GAP;

  if (kind === 'brick' || kind === 'plate' || kind === 'tile') {
    buildHollowRectShell(parts, w, d, H, true);
    if (def.hasTopStuds) {
      addGridStuds(parts, w, d, H);
    }
  } else if (kind === 'corner_l') {
    // L-shape occupying (0,0), (1,0), (0,1) in [-1..1]x[-1..1]
    const x0 = -1 + GAP, x1 = 1 - GAP, xm = 0 - GAP;
    const z0 = -1 + GAP, z1 = 1 - GAP, zm = 0 - GAP;
    // Shape in (x, -z)
    const outer = new THREE.Shape();
    outer.moveTo(x0, -z0);
    outer.lineTo(x1, -z0);
    outer.lineTo(x1, -zm);
    outer.lineTo(xm, -zm);
    outer.lineTo(xm, -z1);
    outer.lineTo(x0, -z1);
    outer.closePath();

    const ceilingT = WALL;
    const wallH = H - ceilingT;
    // Top cap
    const topGeom = extrudeVerticalXZ(outer, ceilingT);
    topGeom.translate(0, wallH, 0);
    parts.push({ geom: topGeom, matIndex: 0 });

    // Hollow skirt
    const hole = new THREE.Path();
    hole.moveTo(x0 + WALL, -(z0 + WALL));
    hole.lineTo(x0 + WALL, -(z1 - WALL));
    hole.lineTo(xm - WALL, -(z1 - WALL));
    hole.lineTo(xm - WALL, -(zm - WALL));
    hole.lineTo(x1 - WALL, -(zm - WALL));
    hole.lineTo(x1 - WALL, -(z0 + WALL));
    hole.closePath();

    const wallShape = outer.clone();
    wallShape.holes.push(hole);
    parts.push({ geom: extrudeVerticalXZ(wallShape, wallH), matIndex: 0 });

    // 3 studs
    parts.push({ geom: makeStud(-0.5, H, -0.5), matIndex: 0 });
    parts.push({ geom: makeStud(0.5, H, -0.5), matIndex: 0 });
    parts.push({ geom: makeStud(-0.5, H, 0.5), matIndex: 0 });
  } else if (kind === 'slope' || kind === 'slope45' || kind === 'slope33' || kind === 'cheese') {
    const topRows = (kind === 'cheese' || d === 1) ? 0 : (kind === 'slope' ? Math.min(d - 1, Math.max(1, Math.floor(d * 0.4))) : (def.topRows || 1));
    const zMin = -d * 0.5 + GAP;
    const zMax = d * 0.5 - GAP;
    const zRidge = topRows > 0 ? (-d * 0.5 + topRows * STUD) : zMin;
    const toeH = kind === 'cheese' ? 0.14 : Math.min(0.24, H * 0.45);
    // Side profile in (-z, y) so x_2d = -z
    const shape = new THREE.Shape();
    shape.moveTo(-zMin, 0);
    shape.lineTo(-zMin, H);
    if (zRidge > zMin + 0.01) {
      shape.lineTo(-zRidge, H);
    }
    shape.lineTo(-zMax, toeH);
    shape.lineTo(-zMax, 0);
    shape.closePath();
    parts.push({ geom: extrudeSideProfileX(shape, aw), matIndex: 0 });
    if (def.hasTopStuds && topRows > 0) {
      addGridStuds(parts, w, d, H, (_ix, iz) => iz < topRows);
    }
  } else if (kind === 'curved_slope') {
    const zMin = -d * 0.5 + GAP;
    const zMax = d * 0.5 - GAP;
    const toeH = 0.2;
    const shape = new THREE.Shape();
    shape.moveTo(-zMax, 0);
    shape.lineTo(-zMax, toeH);
    shape.quadraticCurveTo(-zMin * 0.35, H * 0.96, -zMin, H);
    shape.lineTo(-zMin, 0);
    shape.closePath();
    parts.push({ geom: extrudeSideProfileX(shape, aw), matIndex: 0 });
  } else if (kind === 'inv_slope') {
    const zMin = -d * 0.5 + GAP;
    const zMax = d * 0.5 - GAP;
    const zBack = -d * 0.5 + 1.0;
    const topLip = 0.25;
    const shape = new THREE.Shape();
    shape.moveTo(-zMin, 0);
    shape.lineTo(-zMin, H);
    shape.lineTo(-zMax, H);
    shape.lineTo(-zMax, H - topLip);
    shape.lineTo(-zBack, 0);
    shape.closePath();
    parts.push({ geom: extrudeSideProfileX(shape, aw), matIndex: 0 });
    addGridStuds(parts, w, d, H);
  } else if (kind === 'corner_out') {
    const x0 = -1 + GAP, x1 = 1 - GAP, xm = 0;
    const z0 = -1 + GAP, z1 = 1 - GAP, zm = 0;
    const yToe = 0.25;
    const T_BL = [x0, H, z0], T_BR = [xm, H, z0], T_FR = [xm, H, zm], T_FL = [x0, H, zm];
    const M_BL = [x0, yToe, z0], M_BR = [x1, yToe, z0], M_FR = [x1, yToe, z1], M_FL = [x0, yToe, z1];
    const B_BL = [x0, 0, z0], B_BR = [x1, 0, z0], B_FR = [x1, 0, z1], B_FL = [x0, 0, z1];
    parts.push({
      geom: buildFacetedPolyhedron([
        [T_BL, T_FL, T_FR, T_BR],
        [T_BR, T_FR, M_FR, M_BR],
        [T_FR, T_FL, M_FL, M_FR],
        [T_BL, T_BR, M_BR, M_BL],
        [T_FL, T_BL, M_BL, M_FL],
        [M_BL, M_BR, B_BR, B_BL],
        [M_BR, M_FR, B_FR, B_BR],
        [M_FR, M_FL, B_FL, B_FR],
        [M_FL, M_BL, B_BL, B_FL],
        [B_BL, B_BR, B_FR, B_FL]
      ]),
      matIndex: 0
    });
    parts.push({ geom: makeStud(-0.5, H, -0.5), matIndex: 0 });
  } else if (kind === 'corner_in') {
    const x0 = -1 + GAP, x1 = 1 - GAP, xm = 0;
    const z0 = -1 + GAP, z1 = 1 - GAP, zm = 0;
    const yToe = 0.25;
    const T_BL = [x0, H, z0], T_BR = [x1, H, z0], T_MR = [x1, H, zm], T_CC = [xm, H, zm];
    const T_ML = [xm, H, z1], T_FL = [x0, H, z1], T_LM = [x0, H, zm];
    const M_BR = [x1, yToe, z0], M_FR = [x1, yToe, z1], M_FL = [x0, yToe, z1];
    const B_BL = [x0, 0, z0], B_BR = [x1, 0, z0], B_FR = [x1, 0, z1], B_FL = [x0, 0, z1];
    parts.push({
      geom: buildFacetedPolyhedron([
        [T_BL, T_LM, T_MR, T_BR],
        [T_LM, T_FL, T_ML, T_CC],
        [T_CC, M_FR, T_MR],
        [T_ML, M_FR, T_CC],
        [T_BR, T_MR, M_FR, M_BR],
        [M_BR, M_FR, B_FR, B_BR],
        [T_ML, T_FL, M_FL, M_FR],
        [M_FR, M_FL, B_FL, B_FR],
        [T_BL, T_BR, B_BR, B_BL],
        [T_FL, T_BL, B_BL, B_FL],
        [B_BL, B_BR, B_FR, B_FL]
      ]),
      matIndex: 0
    });
    parts.push({ geom: makeStud(-0.5, H, -0.5), matIndex: 0 });
    parts.push({ geom: makeStud(0.5, H, -0.5), matIndex: 0 });
    parts.push({ geom: makeStud(-0.5, H, 0.5), matIndex: 0 });
  } else if (kind === 'pyramid') {
    const x0 = -w * 0.5 + GAP, x1 = w * 0.5 - GAP;
    const z0 = -d * 0.5 + GAP, z1 = d * 0.5 - GAP;
    const yToe = 0.14;
    const apex = [0, H, 0];
    const M_BL = [x0, yToe, z0], M_BR = [x1, yToe, z0], M_FR = [x1, yToe, z1], M_FL = [x0, yToe, z1];
    const B_BL = [x0, 0, z0], B_BR = [x1, 0, z0], B_FR = [x1, 0, z1], B_FL = [x0, 0, z1];
    parts.push({
      geom: buildFacetedPolyhedron([
        [M_BR, M_BL, apex],
        [M_FR, M_BR, apex],
        [M_FL, M_FR, apex],
        [M_BL, M_FL, apex],
        [M_BL, M_BR, B_BR, B_BL],
        [M_BR, M_FR, B_FR, B_BR],
        [M_FR, M_FL, B_FL, B_FR],
        [M_FL, M_BL, B_BL, B_FL],
        [B_BL, B_BR, B_FR, B_FL]
      ]),
      matIndex: 0
    });
  } else if (kind === 'cylinder') {
    const r = Math.min(w, d) * 0.5 - GAP;
    const body = new THREE.CylinderGeometry(r, r, H, ROUND_SEGS, 1, false);
    body.translate(0, H * 0.5, 0);
    parts.push({ geom: body, matIndex: 0 });
    addGridStuds(parts, w, d, H);
  } else if (kind === 'cone') {
    const rBot = Math.min(w, d) * 0.5 - GAP;
    const rTop = w === 1 ? 0.34 : 0.48;
    const collarH = 0.16;
    const collar = new THREE.CylinderGeometry(rBot, rBot, collarH, ROUND_SEGS, 1, false);
    collar.translate(0, collarH * 0.5, 0);
    parts.push({ geom: collar, matIndex: 0 });
    const frustum = new THREE.CylinderGeometry(rTop, rBot, H - collarH, ROUND_SEGS, 1, false);
    frustum.translate(0, collarH + (H - collarH) * 0.5, 0);
    parts.push({ geom: frustum, matIndex: 0 });
    if (w === 1) {
      parts.push({ geom: makeStud(0, H, 0), matIndex: 0 });
    } else {
      parts.push({ geom: makeStud(0, H, 0), matIndex: 0 });
    }
  } else if (kind === 'dome') {
    const r = Math.min(w, d) * 0.5 - GAP;
    const rimH = 0.16;
    const rim = new THREE.CylinderGeometry(r, r, rimH, ROUND_SEGS, 1, false);
    rim.translate(0, rimH * 0.5, 0);
    parts.push({ geom: rim, matIndex: 0 });
    const dome = new THREE.SphereGeometry(r, ROUND_SEGS, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
    dome.scale(1, (H - rimH) / r, 1);
    dome.translate(0, rimH, 0);
    parts.push({ geom: dome, matIndex: 0 });
    const botCap = new THREE.CircleGeometry(r, ROUND_SEGS);
    botCap.rotateX(Math.PI * 0.5);
    botCap.translate(0, 0.002, 0);
    parts.push({ geom: botCap, matIndex: 0 });
  } else if (kind === 'arch') {
    // w = 3, 4, or 6 along X, d = 1 along Z
    const xMin = -w * 0.5 + GAP;
    const xMax = w * 0.5 - GAP;
    const openHalf = (w - 2) * 0.5;
    const openTop = H - PLATE_H;
    const shape = new THREE.Shape();
    shape.moveTo(xMin, 0);
    shape.lineTo(xMin, H);
    shape.lineTo(xMax, H);
    shape.lineTo(xMax, 0);
    shape.lineTo(openHalf, 0);
    const legH = w === 6 ? 0.35 : 0.25;
    shape.lineTo(openHalf, legH);
    shape.absellipse(0, legH, openHalf, openTop - legH, 0, Math.PI, false, 0);
    shape.lineTo(-openHalf, 0);
    shape.closePath();
    parts.push({ geom: extrudeSideProfileZ(shape, ad), matIndex: 0 });
    addGridStuds(parts, w, d, H);
  } else if (kind === 'wedge') {
    const z0 = -d * 0.5 + GAP;
    const z1 = d * 0.5 - GAP;
    const xLeft = -1 + GAP;
    const xRight = 1 - GAP;
    const shape = new THREE.Shape();
    if (def.side === 'l') {
      // Straight left (-X), diagonal right (+X) tapering from xRight at back (+Z) to 0 at front (-Z)
      shape.moveTo(xLeft, -z0);
      shape.lineTo(0, -z0);
      shape.lineTo(xRight, -z1);
      shape.lineTo(xLeft, -z1);
    } else {
      // Mirror: Straight right (+X), diagonal left (-X)
      shape.moveTo(0, -z0);
      shape.lineTo(xRight, -z0);
      shape.lineTo(xRight, -z1);
      shape.lineTo(xLeft, -z1);
    }
    shape.closePath();
    parts.push({ geom: extrudeVerticalXZ(shape, H), matIndex: 0 });
    // Studs that safely fit inside wedge outline
    addGridStuds(parts, w, d, H, (ix, iz) => {
      const cz = -d * 0.5 + iz + 0.5;
      const t = (cz - z0) / (z1 - z0); // 0 at front, 1 at back
      if (def.side === 'l') {
        if (ix === 0) return true;
        const maxX = 0 + xRight * t;
        return 0.5 + STUD_R <= maxX - 0.03;
      } else {
        if (ix === 1) return true;
        const minX = 0 + xLeft * t;
        return -0.5 - STUD_R >= minX + 0.03;
      }
    });
  } else if (kind === 'window') {
    const frameT = 0.24;
    const sillH = 0.28;
    const headH = 0.34;
    const innerH = H - sillH - headH;
    // Sill & header
    parts.push({ geom: makeBox(aw, sillH, ad, 0, sillH * 0.5, 0), matIndex: 0 });
    parts.push({ geom: makeBox(aw, headH, ad, 0, H - headH * 0.5, 0), matIndex: 0 });
    // Left & right posts
    parts.push({ geom: makeBox(frameT, innerH, ad, -aw * 0.5 + frameT * 0.5, sillH + innerH * 0.5, 0), matIndex: 0 });
    parts.push({ geom: makeBox(frameT, innerH, ad, aw * 0.5 - frameT * 0.5, sillH + innerH * 0.5, 0), matIndex: 0 });
    if (w >= 4) {
      // Center mullion
      parts.push({ geom: makeBox(0.18, innerH, ad * 0.85, 0, sillH + innerH * 0.5, 0), matIndex: 0 });
    }
    // Glass pane (matIndex 1)
    const paneW = aw - 2 * frameT + 0.02;
    parts.push({ geom: makeBox(paneW, innerH + 0.02, 0.14, 0, sillH + innerH * 0.5, 0), matIndex: 1 });
    addGridStuds(parts, w, d, H);
  } else if (kind === 'door_frame') {
    const postW = 1.0 - 2 * GAP;
    const headH = PLATE_H;
    const postH = H - headH;
    parts.push({ geom: makeBox(postW, postH, ad, -1.5, postH * 0.5, 0), matIndex: 0 });
    parts.push({ geom: makeBox(postW, postH, ad, 1.5, postH * 0.5, 0), matIndex: 0 });
    parts.push({ geom: makeBox(aw, headH, ad, 0, H - headH * 0.5, 0), matIndex: 0 });
    addGridStuds(parts, w, d, H);
  } else if (kind === 'fence') {
    const baseH = 0.22;
    const topH = 0.26;
    const barD = 0.34;
    parts.push({ geom: makeBox(aw, baseH, ad * 0.88, 0, baseH * 0.5, 0), matIndex: 0 });
    parts.push({ geom: makeBox(aw, topH, ad * 0.88, 0, H - topH * 0.5, 0), matIndex: 0 });
    const postH = H - baseH - topH;
    for (let i = 0; i < 5; i++) {
      const px = -aw * 0.5 + 0.18 + (i * (aw - 0.36)) / 4;
      parts.push({ geom: makeBox(0.18, postH, barD, px, baseH + postH * 0.5, 0), matIndex: 0 });
    }
    addGridStuds(parts, w, d, H);
  } else if (kind === 'stairs') {
    // 4 steps descending along +Z
    for (let s = 0; s < 4; s++) {
      const stepH = (4 - s) * PLATE_H;
      const cz = -1.5 + s * 1.0;
      parts.push({ geom: makeBox(aw, stepH, 1.0 - GAP * 1.5, 0, stepH * 0.5, cz), matIndex: 0 });
      parts.push({ geom: makeStud(-0.5, stepH, cz), matIndex: 0 });
      parts.push({ geom: makeStud(0.5, stepH, cz), matIndex: 0 });
    }
  } else if (kind === 'wheel_single') {
    // Left 1x2 mounting brick (y = 0.4..1.2) + axle + wheel+tire on right (x = +0.5, y = 0.6)
    const mountW = 1.0 - 2 * GAP;
    parts.push({ geom: makeBox(mountW, 0.8, ad, -0.5, 0.8, 0), matIndex: 0 });
    parts.push({ geom: makeStud(-0.5, 1.2, -0.5), matIndex: 0 });
    parts.push({ geom: makeStud(-0.5, 1.2, 0.5), matIndex: 0 });
    // Axle pin
    const axle = new THREE.CylinderGeometry(0.12, 0.12, 0.72, 12);
    axle.rotateZ(Math.PI * 0.5);
    axle.translate(0.24, 0.6, 0);
    parts.push({ geom: axle, matIndex: 0 });
    // Rim
    const rim = new THREE.CylinderGeometry(0.36, 0.36, 0.72, 20);
    rim.rotateZ(Math.PI * 0.5);
    rim.translate(0.5, 0.6, 0);
    parts.push({ geom: rim, matIndex: 0 });
    // Rubber tire (radius = 0.6 -> bottom touches y = 0, top touches y = 1.2)
    const tire = new THREE.CylinderGeometry(0.6, 0.6, 0.64, 24);
    tire.rotateZ(Math.PI * 0.5);
    tire.translate(0.5, 0.6, 0);
    parts.push({ geom: tire, matIndex: 1 });
  } else if (kind === 'wheel_axle') {
    // Center 2x2 mount (x in [-1, 1], y in [0.4..1.2]) + 2 wheels on left (-1.5) & right (+1.5)
    const mountW = 2.0 - 2 * GAP;
    parts.push({ geom: makeBox(mountW, 0.8, ad, 0, 0.8, 0), matIndex: 0 });
    for (const sx of [-0.5, 0.5]) {
      for (const sz of [-0.5, 0.5]) {
        parts.push({ geom: makeStud(sx, 1.2, sz), matIndex: 0 });
      }
    }
    const axle = new THREE.CylinderGeometry(0.12, 0.12, 3.2, 12);
    axle.rotateZ(Math.PI * 0.5);
    axle.translate(0, 0.6, 0);
    parts.push({ geom: axle, matIndex: 0 });
    for (const wx of [-1.5, 1.5]) {
      const rim = new THREE.CylinderGeometry(0.36, 0.36, 0.72, 20);
      rim.rotateZ(Math.PI * 0.5);
      rim.translate(wx, 0.6, 0);
      parts.push({ geom: rim, matIndex: 0 });
      const tire = new THREE.CylinderGeometry(0.6, 0.6, 0.64, 24);
      tire.rotateZ(Math.PI * 0.5);
      tire.translate(wx, 0.6, 0);
      parts.push({ geom: tire, matIndex: 1 });
    }
  } else if (kind === 'snot' || kind === 'snot4') {
    buildHollowRectShell(parts, 1, 1, H, false);
    parts.push({ geom: makeStud(0, H, 0), matIndex: 0 });
    if (kind === 'snot') {
      parts.push({ geom: makeSideStud(0, H * 0.5, 0.5 - GAP, 0, 1), matIndex: 0 });
    } else {
      parts.push({ geom: makeSideStud(0, H * 0.5, 0.5 - GAP, 0, 1), matIndex: 0 });
      parts.push({ geom: makeSideStud(0, H * 0.5, -0.5 + GAP, 0, -1), matIndex: 0 });
      parts.push({ geom: makeSideStud(0.5 - GAP, H * 0.5, 0, 1, 0), matIndex: 0 });
      parts.push({ geom: makeSideStud(-0.5 + GAP, H * 0.5, 0, -1, 0), matIndex: 0 });
    }
  }

  return mergeParts(parts);
}

// =========================================================================
// 6. PROCEDURAL ISOMETRIC SVG ICON GENERATOR FOR EVERY BRICK
// =========================================================================
function generateBrickSVG(def) {
  const { w, d, hPlates, kind } = def;
  // Normalize view scale so large plates (6x6) fit inside 54x46 nicely
  const span = Math.max(w + d, hPlates * 0.5 + 2.2);
  const s = 34 / Math.max(2.8, span);
  const cos30 = 0.866;
  const sin30 = 0.5;
  const iso = (x, y, z) => {
    const px = 27 + (x - z) * cos30 * s;
    const py = 30 + (x + z) * sin30 * s - y * s;
    return [px.toFixed(1), py.toFixed(1)];
  };
  const pts = (arr) => arr.map(p => iso(p[0], p[1], p[2]).join(',')).join(' ');

  const H = hPlates * 0.4;
  const hw = w * 0.5;
  const hd = d * 0.5;

  // Studio palette for clear icon contrast
  let topFill = '#60a5fa';
  let leftFill = '#3b82f6';
  let rightFill = '#1d4ed8';
  if (def.category === 'plates') { topFill = '#fbbf24'; leftFill = '#f59e0b'; rightFill = '#b45309'; }
  else if (def.category === 'slopes') { topFill = '#f87171'; leftFill = '#ef4444'; rightFill = '#b91c1c'; }
  else if (def.category === 'rounds') { topFill = '#34d399'; leftFill = '#10b981'; rightFill = '#047857'; }
  else if (def.category === 'wedges') { topFill = '#a78bfa'; leftFill = '#8b5cf6'; rightFill = '#6d28d9'; }
  else if (def.category === 'special') { topFill = '#fb923c'; leftFill = '#f97316'; rightFill = '#c2410c'; }
  else if (def.category === 'custom') { topFill = '#38bdf8'; leftFill = '#0284c7'; rightFill = '#0369a1'; }

  const stroke = 'stroke="#0f172a" stroke-width="0.9" stroke-linejoin="round"';
  let body = '';

  if (kind === 'slope' || kind === 'slope45' || kind === 'slope33' || kind === 'cheese' || kind === 'curved_slope') {
    const ridgeZ = kind === 'cheese' || kind === 'curved_slope' ? -hd : (-hd + (def.topRows || 1));
    const toe = 0.2;
    body += `<polygon points="${pts([[-hw,0,hd],[hw,0,hd],[hw,toe,hd],[-hw,toe,hd]])}" fill="${rightFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[hw,0,-hd],[hw,0,hd],[hw,toe,hd],[hw,H,ridgeZ],[hw,H,-hd]])}" fill="${leftFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[-hw,H,ridgeZ],[hw,H,ridgeZ],[hw,toe,hd],[-hw,toe,hd]])}" fill="${topFill}" ${stroke}/>`;
    if (ridgeZ > -hd) {
      body += `<polygon points="${pts([[-hw,H,-hd],[hw,H,-hd],[hw,H,ridgeZ],[-hw,H,ridgeZ]])}" fill="${topFill}" ${stroke}/>`;
    }
  } else if (kind === 'inv_slope') {
    const backZ = -hd + 1;
    body += `<polygon points="${pts([[-hw,H,-hd],[hw,H,-hd],[hw,H,hd],[-hw,H,hd]])}" fill="${topFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[-hw,0,backZ],[hw,0,backZ],[hw,H-0.25,hd],[-hw,H-0.25,hd]])}" fill="${rightFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[hw,0,-hd],[hw,0,backZ],[hw,H-0.25,hd],[hw,H,hd],[hw,H,-hd]])}" fill="${leftFill}" ${stroke}/>`;
  } else if (kind === 'corner_out') {
    body += `<polygon points="${pts([[0,H,0],[hw,0.25,hd],[hw,0.25,-hd],[0,H,-hd]])}" fill="${leftFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[-hw,0.25,hd],[hw,0.25,hd],[0,H,0],[-hw,H,0]])}" fill="${rightFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[-hw,H,-hd],[0,H,-hd],[0,H,0],[-hw,H,0]])}" fill="${topFill}" ${stroke}/>`;
  } else if (kind === 'corner_in') {
    body += `<polygon points="${pts([[-hw,H,-hd],[hw,H,-hd],[hw,H,0],[0,H,0],[0,H,hd],[-hw,H,hd]])}" fill="${topFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[0,H,0],[hw,H,0],[hw,0.25,hd]])}" fill="${leftFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[0,H,0],[hw,0.25,hd],[0,H,hd]])}" fill="${rightFill}" ${stroke}/>`;
  } else if (kind === 'pyramid') {
    body += `<polygon points="${pts([[-hw,0,hd],[hw,0,hd],[0,H,0]])}" fill="${rightFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[hw,0,hd],[hw,0,-hd],[0,H,0]])}" fill="${leftFill}" ${stroke}/>`;
  } else if (kind === 'cylinder' || kind === 'cone' || kind === 'dome') {
    const [cx, cyTop] = iso(0, H, 0);
    const [, cyBot] = iso(0, 0, 0);
    const rx = hw * 1.45 * s;
    const ry = rx * 0.56;
    if (kind === 'dome') {
      body += `<path d="M ${cx - rx} ${cyBot} A ${rx} ${cyBot - cyTop + ry * 0.4} 0 0 1 ${+cx + rx} ${cyBot} A ${rx} ${ry} 0 0 1 ${cx - rx} ${cyBot} Z" fill="${leftFill}" ${stroke}/>`;
    } else {
      const topScale = kind === 'cone' ? 0.5 : 1;
      body += `<path d="M ${cx - rx * topScale} ${cyTop} L ${cx - rx} ${cyBot} A ${rx} ${ry} 0 0 0 ${+cx + rx} ${cyBot} L ${+cx + rx * topScale} ${cyTop} Z" fill="${leftFill}" ${stroke}/>`;
      body += `<ellipse cx="${cx}" cy="${cyTop}" rx="${rx * topScale}" ry="${ry * topScale}" fill="${topFill}" ${stroke}/>`;
    }
  } else if (kind === 'arch') {
    body += `<polygon points="${pts([[-hw,0,hd],[hw,0,hd],[hw,H,hd],[-hw,H,hd]])}" fill="${rightFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[hw,0,-hd],[hw,0,hd],[hw,H,hd],[hw,H,-hd]])}" fill="${leftFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[-hw,H,-hd],[hw,H,-hd],[hw,H,hd],[-hw,H,hd]])}" fill="${topFill}" ${stroke}/>`;
    // Arch cutout illusion
    const [a1x, a1y] = iso(-(hw - 1), 0, hd);
    const [a2x, a2y] = iso((hw - 1), 0, hd);
    const [amx, amy] = iso(0, H * 0.72, hd);
    body += `<path d="M ${a1x} ${a1y} Q ${amx} ${amy} ${a2x} ${a2y} Z" fill="#f8fafc" ${stroke}/>`;
  } else if (kind === 'wedge') {
    const xFrontL = def.side === 'l' ? -hw : 0;
    const xFrontR = def.side === 'l' ? 0 : hw;
    body += `<polygon points="${pts([[xFrontL,0,-hd],[xFrontR,0,-hd],[hw,0,hd],[-hw,0,hd]])}" fill="${rightFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[xFrontL,H,-hd],[xFrontR,H,-hd],[hw,H,hd],[-hw,H,hd]])}" fill="${topFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[xFrontR,0,-hd],[hw,0,hd],[hw,H,hd],[xFrontR,H,-hd]])}" fill="${leftFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[-hw,0,hd],[hw,0,hd],[hw,H,hd],[-hw,H,hd]])}" fill="${rightFill}" ${stroke}/>`;
  } else if (kind === 'window') {
    body += `<polygon points="${pts([[-hw,0,hd],[hw,0,hd],[hw,H,hd],[-hw,H,hd]])}" fill="${rightFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[hw,0,-hd],[hw,0,hd],[hw,H,hd],[hw,H,-hd]])}" fill="${leftFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[-hw,H,-hd],[hw,H,-hd],[hw,H,hd],[-hw,H,hd]])}" fill="${topFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[-hw+0.25,0.28,hd],[hw-0.25,0.28,hd],[hw-0.25,H-0.28,hd],[-hw+0.25,H-0.28,hd]])}" fill="#bae6fd" ${stroke}/>`;
  } else if (kind === 'door_frame') {
    body += `<polygon points="${pts([[-hw,0,hd],[hw,0,hd],[hw,H,hd],[-hw,H,hd]])}" fill="${rightFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[hw,0,-hd],[hw,0,hd],[hw,H,hd],[hw,H,-hd]])}" fill="${leftFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[-hw,H,-hd],[hw,H,-hd],[hw,H,hd],[-hw,H,hd]])}" fill="${topFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[-hw+0.8,0,hd],[hw-0.8,0,hd],[hw-0.8,H-0.4,hd],[-hw+0.8,H-0.4,hd]])}" fill="#f8fafc" ${stroke}/>`;
  } else if (kind === 'stairs') {
    for (let i = 0; i < 4; i++) {
      const sh = (4 - i) * 0.4;
      const zA = -hd + i;
      const zB = zA + 1;
      body += `<polygon points="${pts([[hw,0,zA],[hw,0,zB],[hw,sh,zB],[hw,sh,zA]])}" fill="${leftFill}" ${stroke}/>`;
      body += `<polygon points="${pts([[-hw,sh,zA],[hw,sh,zA],[hw,sh,zB],[-hw,sh,zB]])}" fill="${topFill}" ${stroke}/>`;
      body += `<polygon points="${pts([[-hw,0,zB],[hw,0,zB],[hw,sh,zB],[-hw,sh,zB]])}" fill="${rightFill}" ${stroke}/>`;
    }
  } else if (kind === 'wheel_single' || kind === 'wheel_axle') {
    body += `<polygon points="${pts([[-hw*0.5,0.4,hd],[hw*0.5,0.4,hd],[hw*0.5,H,hd],[-hw*0.5,H,hd]])}" fill="${rightFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[-hw*0.5,H,-hd],[hw*0.5,H,-hd],[hw*0.5,H,hd],[-hw*0.5,H,hd]])}" fill="${topFill}" ${stroke}/>`;
    const wx = kind === 'wheel_single' ? 0.5 : 1.35;
    const [wcx, wcy] = iso(wx, 0.58, 0.2);
    body += `<circle cx="${wcx}" cy="${wcy}" r="${Math.max(6, s * 0.52)}" fill="#1e293b" ${stroke}/>`;
    body += `<circle cx="${wcx}" cy="${wcy}" r="${Math.max(3, s * 0.28)}" fill="${topFill}" ${stroke}/>`;
    if (kind === 'wheel_axle') {
      const [w2x, w2y] = iso(-1.35, 0.58, 0.2);
      body += `<circle cx="${w2x}" cy="${w2y}" r="${Math.max(6, s * 0.52)}" fill="#1e293b" ${stroke}/>`;
      body += `<circle cx="${w2x}" cy="${w2y}" r="${Math.max(3, s * 0.28)}" fill="${topFill}" ${stroke}/>`;
    }
  } else if (kind === 'corner_l') {
    body += `<polygon points="${pts([[-hw,H,-hd],[hw,H,-hd],[hw,H,0],[0,H,0],[0,H,hd],[-hw,H,hd]])}" fill="${topFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[-hw,0,hd],[0,0,hd],[0,H,hd],[-hw,H,hd]])}" fill="${rightFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[0,0,0],[hw,0,0],[hw,H,0],[0,H,0]])}" fill="${rightFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[hw,0,-hd],[hw,0,0],[hw,H,0],[hw,H,-hd]])}" fill="${leftFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[0,0,0],[0,0,hd],[0,H,hd],[0,H,0]])}" fill="${leftFill}" ${stroke}/>`;
  } else {
    // Rectangular brick/plate/tile/fence/snot
    body += `<polygon points="${pts([[-hw,0,hd],[hw,0,hd],[hw,H,hd],[-hw,H,hd]])}" fill="${rightFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[hw,0,-hd],[hw,0,hd],[hw,H,hd],[hw,H,-hd]])}" fill="${leftFill}" ${stroke}/>`;
    body += `<polygon points="${pts([[-hw,H,-hd],[hw,H,-hd],[hw,H,hd],[-hw,H,hd]])}" fill="${topFill}" ${stroke}/>`;
    if (kind === 'fence') {
      body += `<polygon points="${pts([[-hw+0.2,0.25,hd],[hw-0.2,0.25,hd],[hw-0.2,H-0.25,hd],[-hw+0.2,H-0.25,hd]])}" fill="#f8fafc" opacity="0.85"/>`;
    }
    if (kind === 'snot' || kind === 'snot4') {
      const [sx, sy] = iso(0, H * 0.5, hd + 0.14);
      body += `<circle cx="${sx}" cy="${sy}" r="${Math.max(2.6, s * 0.26)}" fill="${topFill}" ${stroke}/>`;
      if (kind === 'snot4') {
        const [sx2, sy2] = iso(hw + 0.14, H * 0.5, 0);
        body += `<circle cx="${sx2}" cy="${sy2}" r="${Math.max(2.6, s * 0.26)}" fill="${topFill}" ${stroke}/>`;
      }
    }
  }

  // Draw simplified top studs for readability when applicable
  if (def.hasTopStuds && kind !== 'cone' && kind !== 'stairs') {
    const stepX = w > 4 ? 2 : 1;
    const stepZ = d > 4 ? 2 : 1;
    for (let ix = 0; ix < w; ix += stepX) {
      for (let iz = 0; iz < d; iz += stepZ) {
        if (kind === 'corner_l' && ix === 1 && iz === 1) continue;
        if ((kind === 'slope45' || kind === 'slope33') && iz >= (def.topRows || 1)) continue;
        if (kind === 'corner_out' && (ix > 0 || iz > 0)) continue;
        if (kind === 'corner_in' && ix === 1 && iz === 1) continue;
        if (kind === 'wedge' && ((def.side === 'l' && ix === 1 && iz < d - 1) || (def.side === 'r' && ix === 0 && iz < d - 1))) continue;
        const [sx, sy] = iso(-hw + ix + 0.5, H + 0.08, -hd + iz + 0.5);
        const r = Math.max(1.4, s * 0.24);
        body += `<ellipse cx="${sx}" cy="${sy}" rx="${r}" ry="${r * 0.58}" fill="${topFill}" stroke="#0f172a" stroke-width="0.7"/>`;
      }
    }
  }

  return `<svg viewBox="0 0 54 46" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
}

// =========================================================================
// 7. THREE.JS SCENE, LIGHTING, STUDIO ENVIRONMENT & BASEPLATE
// =========================================================================
const viewportEl = document.getElementById('viewport');
const scene = new THREE.Scene();
scene.background = new THREE.Color('#e8eef6');
scene.fog = new THREE.Fog('#e8eef6', 75, 165);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 300);
camera.position.set(18, 16, 20);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false; // Performance: only re-render shadow map when bricks change!
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
viewportEl.appendChild(renderer.domElement);

// Studio IBL environment for glossy ABS plastic reflections
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.65;

// Multi-directional Studio Lighting
const hemiLight = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 0.65);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xfffcf5, 1.8);
keyLight.position.set(22, 36, 24);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 2;
keyLight.shadow.camera.far = 110;
const dCam = 30;
keyLight.shadow.camera.left = -dCam;
keyLight.shadow.camera.right = dCam;
keyLight.shadow.camera.top = dCam;
keyLight.shadow.camera.bottom = -dCam;
keyLight.shadow.bias = -0.0005;
keyLight.shadow.normalBias = 0.025;
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.55);
fillLight.position.set(-20, 18, -18);
scene.add(fillLight);

// OrbitControls: Left = null (Build), Right = Orbit, Shift+Right = Pan, Wheel = Zoom
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 4;
controls.maxDistance = 95;
controls.maxPolarAngle = Math.PI * 0.88; // Allow looking beneath overhanging bricks
controls.mouseButtons = {
  LEFT: null,
  MIDDLE: THREE.MOUSE.PAN,
  RIGHT: THREE.MOUSE.ROTATE
};
controls.target.set(0, 1, 0);
controls.update();

// Baseplate Group
const baseplateGroup = new THREE.Group();
scene.add(baseplateGroup);

let baseplateW = 32;
let baseplateD = 32;
let baseplateColor = '#cbd5e1';
let showGrid = true;
let baseplateMesh = null;
let baseplateStudsMesh = null;
let baseplateGrid = null;
const baseplateStudGeo = new THREE.CylinderGeometry(STUD_R, STUD_R, STUD_H, 12, 1, false);
baseplateStudGeo.translate(0, STUD_H * 0.5, 0);
const baseplateMat = new THREE.MeshStandardMaterial({ color: baseplateColor, roughness: 0.34, metalness: 0.02 });

// Ambient ground plane to catch soft baseplate shadows
const floorShadowMat = new THREE.ShadowMaterial({ opacity: 0.14 });
const floorPlane = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), floorShadowMat);
floorPlane.rotation.x = -Math.PI * 0.5;
floorPlane.position.y = -PLATE_H - 0.02;
floorPlane.receiveShadow = true;
scene.add(floorPlane);

let shadowDirty = true;
function markShadowDirty() {
  shadowDirty = true;
}

function createRectGrid(w, d) {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const verts = [];
  for (let ix = 0; ix <= w; ix++) {
    const x = -hw + ix;
    verts.push(x, 0, -hd, x, 0, hd);
  }
  for (let iz = 0; iz <= d; iz++) {
    const z = -hd + iz;
    verts.push(-hw, 0, z, hw, 0, z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  const mat = new THREE.LineBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.28 });
  return new THREE.LineSegments(geo, mat);
}

function rebuildBaseplate() {
  while (baseplateGroup.children.length > 0) {
    const child = baseplateGroup.children.pop();
    if (child !== baseplateStudsMesh && child.geometry) child.geometry.dispose();
    if (child === baseplateGrid && child.material) child.material.dispose();
    if (child === baseplateStudsMesh) child.dispose();
  }
  baseplateMat.color.set(baseplateColor);

  const slabGeo = new THREE.BoxGeometry(baseplateW, PLATE_H, baseplateD);
  slabGeo.translate(0, -PLATE_H * 0.5, 0);
  baseplateMesh = new THREE.Mesh(slabGeo, baseplateMat);
  baseplateMesh.receiveShadow = true;
  baseplateMesh.castShadow = true;
  baseplateGroup.add(baseplateMesh);

  // Baseplate Studs via InstancedMesh (1 draw call for up to 6400 studs!)
  const count = baseplateW * baseplateD;
  baseplateStudsMesh = new THREE.InstancedMesh(baseplateStudGeo, baseplateMat, count);
  baseplateStudsMesh.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const halfW = baseplateW * 0.5;
  const halfD = baseplateD * 0.5;
  let idx = 0;
  for (let ix = 0; ix < baseplateW; ix++) {
    for (let iz = 0; iz < baseplateD; iz++) {
      dummy.position.set(ix - halfW + 0.5, 0, iz - halfD + 0.5);
      dummy.updateMatrix();
      baseplateStudsMesh.setMatrixAt(idx++, dummy.matrix);
    }
  }
  baseplateStudsMesh.instanceMatrix.needsUpdate = true;
  baseplateGroup.add(baseplateStudsMesh);

  // Rectangular Guide Grid
  baseplateGrid = createRectGrid(baseplateW, baseplateD);
  baseplateGrid.position.y = 0.006;
  baseplateGrid.visible = showGrid;
  baseplateGroup.add(baseplateGrid);

  // Update key light shadow camera frustum to fit rectangular baseplate
  const shadowPad = Math.max(baseplateW, baseplateD) * 0.78;
  keyLight.shadow.camera.left = -shadowPad;
  keyLight.shadow.camera.right = shadowPad;
  keyLight.shadow.camera.top = shadowPad;
  keyLight.shadow.camera.bottom = -shadowPad;
  keyLight.shadow.camera.updateProjectionMatrix();

  markShadowDirty();
}

// Blueprint Guide Group
const blueprintGroup = new THREE.Group();
blueprintGroup.name = 'LEGO_Blueprint_Guide';
scene.add(blueprintGroup);
const blueprintMatCache = new Map();
let blueprintItems = []; // { id, defId, def, colorId, pos, quat, aabbs, matched, guideMesh }
let blueprintVisible = true;
let autoMatchBlueprint = true;
let blueprintName = '';

function getBlueprintGuideMat(colorId) {
  if (blueprintMatCache.has(colorId)) return blueprintMatCache.get(colorId);
  const spec = COLOR_MAP.get(colorId) || COLORS[0];
  const mat = new THREE.MeshStandardMaterial({
    color: spec.hex,
    emissive: spec.hex,
    emissiveIntensity: 0.12,
    transparent: true,
    opacity: 0.34,
    roughness: 0.4,
    depthWrite: false
  });
  blueprintMatCache.set(colorId, mat);
  return mat;
}

function frameModelCamera(items) {
  let maxY = 4;
  for (const it of items) {
    if (it.pos && it.pos[1] > maxY) maxY = it.pos[1];
  }
  const dist = Math.max(18, Math.max(baseplateW, baseplateD) * 0.9, maxY * 1.45);
  controls.target.set(0, Math.min(10, maxY * 0.42), 0);
  camera.position.set(dist * 0.68, Math.max(dist * 0.52, maxY * 0.72), dist * 0.86);
  controls.update();
}

function clearBlueprint() {
  while (blueprintGroup.children.length > 0) {
    blueprintGroup.remove(blueprintGroup.children[0]);
  }
  blueprintItems = [];
  blueprintName = '';
  document.getElementById('blueprint-hud').classList.remove('visible');
}

function updateBlueprintHUD() {
  const hud = document.getElementById('blueprint-hud');
  if (blueprintItems.length === 0) {
    hud.classList.remove('visible');
    return;
  }
  const total = blueprintItems.length;
  let done = 0;
  for (const item of blueprintItems) if (item.matched) done++;
  const pct = Math.round((done / total) * 100);
  document.getElementById('bp-hud-title').textContent = `📐 ${blueprintName}`;
  document.getElementById('bp-hud-count').textContent = `${done} / ${total} (${pct}%)`;
  document.getElementById('bp-progress-bar').style.width = `${pct}%`;
  hud.classList.add('visible');
  if (done === total && total > 0) {
    setStatusBadge('Hoàn thành hình mẫu!', 'valid');
  }
}

function syncBlueprintMatches() {
  if (blueprintItems.length === 0) return;
  for (const bp of blueprintItems) {
    let isMatched = false;
    const keys = cellKeysForBoxes(bp.aabbs);
    const checked = new Set();
    for (const k of keys) {
      const bucket = spatialGrid.get(k);
      if (!bucket) continue;
      for (const id of bucket) {
        if (checked.has(id)) continue;
        checked.add(id);
        const rec = placedBricks.get(id);
        if (!rec) continue;
        for (const ba of bp.aabbs) {
          for (const bb of rec.aabbs) {
            if (aabbOverlap(ba, bb, 0.18)) {
              isMatched = true;
              break;
            }
          }
          if (isMatched) break;
        }
        if (isMatched) break;
      }
      if (isMatched) break;
    }
    bp.matched = isMatched;
    bp.guideMesh.visible = blueprintVisible && !bp.matched;
  }
  updateBlueprintHUD();
}

function startBlueprint(name, rawItems, minW, minD) {
  clearBlueprint();
  if (minW > baseplateW || minD > baseplateD) {
    applyBaseplateSize(Math.max(baseplateW, minW), Math.max(baseplateD, minD), false);
  }
  blueprintName = name;
  blueprintVisible = true;
  document.getElementById('bp-toggle-vis').textContent = '👁️ Hiện';
  document.getElementById('bp-toggle-vis').classList.add('active');
  let idx = 1;
  for (const raw of rawItems) {
    const def = BRICK_MAP.get(raw.defId);
    if (!def) continue;
    const pos = new THREE.Vector3(...raw.pos);
    const quat = new THREE.Quaternion(...raw.quat);
    const aabbs = computeWorldAABBs(def, pos, quat);
    const { geometry, multiMatIndices } = getBrickGeometry(def);
    const guideMat = getBlueprintGuideMat(raw.colorId);
    const mat = multiMatIndices ? multiMatIndices.map(() => guideMat) : guideMat;
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.copy(pos);
    mesh.quaternion.copy(quat);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.renderOrder = 5;
    const bpItem = {
      id: idx++,
      defId: raw.defId,
      def,
      colorId: raw.colorId,
      pos,
      quat,
      aabbs,
      matched: false,
      guideMesh: mesh
    };
    mesh.userData.bpItem = bpItem;
    blueprintGroup.add(mesh);
    blueprintItems.push(bpItem);
  }
  syncBlueprintMatches();
  frameModelCamera(rawItems);
}

function placeModelImmediate(rawItems, minW, minD) {
  clearSceneAll(false);
  clearBlueprint();
  const targetW = Math.max(32, minW || 32);
  const targetD = Math.max(32, minD || 32);
  if (targetW !== baseplateW || targetD !== baseplateD) {
    baseplateW = targetW;
    baseplateD = targetD;
    syncBaseplateControlsUI();
    rebuildBaseplate();
  }
  for (const raw of rawItems) {
    addBrickInternal({
      id: nextBrickId++,
      defId: raw.defId,
      colorId: raw.colorId,
      pos: raw.pos,
      quat: raw.quat
    });
  }
  undoStack.length = 0;
  redoStack.length = 0;
  updateHistoryButtons();
  frameModelCamera(rawItems);
}

function fillRemainingBlueprint() {
  if (blueprintItems.length === 0) return;
  const added = [];
  for (const bp of blueprintItems) {
    if (bp.matched) continue;
    const status = checkPlacementValid(bp.aabbs);
    if (status.valid) {
      const snap = {
        id: nextBrickId++,
        defId: bp.defId,
        colorId: bp.colorId,
        pos: [bp.pos.x, bp.pos.y, bp.pos.z],
        quat: [bp.quat.x, bp.quat.y, bp.quat.z, bp.quat.w]
      };
      addBrickInternal(snap);
      added.push(snap);
    }
  }
  if (added.length > 0) {
    pushAction({ type: 'batchAdd', bricks: added });
  }
  syncBlueprintMatches();
  updateGhostAndHover();
}

// Placed Bricks Container
const placedBricksGroup = new THREE.Group();
placedBricksGroup.name = 'LEGO_Model';
scene.add(placedBricksGroup);

// =========================================================================
// 8. SPATIAL HASH & MULTI-BOX COLLISION ENGINE
// =========================================================================
const placedBricks = new Map(); // id -> brickRecord
const spatialGrid = new Map();  // cellKey -> Set<id>
let nextBrickId = 1;

function cellKeysForBoxes(aabbs) {
  const keys = new Set();
  for (const b of aabbs) {
    const minX = Math.floor(b.minX + 0.03);
    const maxX = Math.floor(b.maxX - 0.03);
    const minY = Math.floor((b.minY + 0.02) / PLATE_H);
    const maxY = Math.floor((b.maxY - 0.02) / PLATE_H);
    const minZ = Math.floor(b.minZ + 0.03);
    const maxZ = Math.floor(b.maxZ - 0.03);
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          keys.add(`${x},${y},${z}`);
        }
      }
    }
  }
  return keys;
}

function computeWorldAABBs(def, pos, quat) {
  const mat = new THREE.Matrix4().compose(pos, quat, new THREE.Vector3(1, 1, 1));
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  return def.colliders.map(c => {
    p1.set(c[0], c[1], c[2]).applyMatrix4(mat);
    p2.set(c[3], c[4], c[5]).applyMatrix4(mat);
    return {
      minX: Math.min(p1.x, p2.x),
      minY: Math.min(p1.y, p2.y),
      minZ: Math.min(p1.z, p2.z),
      maxX: Math.max(p1.x, p2.x),
      maxY: Math.max(p1.y, p2.y),
      maxZ: Math.max(p1.z, p2.z)
    };
  });
}

function aabbOverlap(a, b, eps = 0.025) {
  return (
    a.maxX > b.minX + eps && a.minX < b.maxX - eps &&
    a.maxY > b.minY + eps && a.minY < b.maxY - eps &&
    a.maxZ > b.minZ + eps && a.minZ < b.maxZ - eps
  );
}

function checkPlacementValid(aabbs) {
  const halfW = baseplateW * 0.5;
  const halfD = baseplateD * 0.5;
  for (const b of aabbs) {
    if (
      b.minX < -halfW - 0.03 || b.maxX > halfW + 0.03 ||
      b.minZ < -halfD - 0.03 || b.maxZ > halfD + 0.03 ||
      b.minY < -0.02
    ) {
      return { valid: false, reason: 'Ngoài giới hạn bàn' };
    }
  }
  const keys = cellKeysForBoxes(aabbs);
  const checked = new Set();
  for (const k of keys) {
    const bucket = spatialGrid.get(k);
    if (!bucket) continue;
    for (const id of bucket) {
      if (checked.has(id)) continue;
      checked.add(id);
      const other = placedBricks.get(id);
      if (!other) continue;
      for (const ba of aabbs) {
        for (const bb of other.aabbs) {
          if (aabbOverlap(ba, bb)) {
            return { valid: false, reason: 'Va chạm gạch khác' };
          }
        }
      }
    }
  }
  return { valid: true, reason: 'Đặt hợp lệ' };
}

function addToSpatialGrid(id, aabbs) {
  const keys = cellKeysForBoxes(aabbs);
  for (const k of keys) {
    let bucket = spatialGrid.get(k);
    if (!bucket) {
      bucket = new Set();
      spatialGrid.set(k, bucket);
    }
    bucket.add(id);
  }
  return keys;
}

function removeFromSpatialGrid(id, keys) {
  for (const k of keys) {
    const bucket = spatialGrid.get(k);
    if (!bucket) continue;
    bucket.delete(id);
    if (bucket.size === 0) spatialGrid.delete(k);
  }
}

// =========================================================================
// 9. ORIENTATION, SNAPPING & GHOST PREVIEW
// =========================================================================
let currentMode = 'build'; // 'build' | 'paint' | 'erase' | 'eyedropper'
let selectedDefId = 'brick_2x4';
let selectedColorId = 's_red';
let rotY = 0;   // 0, 1, 2, 3 (90° increments)
let tilt = 0;   // 0 = upright, 1 = sideways 90°, 2 = upside down 180°

// Ghost Preview Mesh + Edge Highlight
const ghostValidMat = new THREE.MeshStandardMaterial({
  color: 0x22c55e, transparent: true, opacity: 0.52, roughness: 0.3, depthWrite: false
});
const ghostInvalidMat = new THREE.MeshStandardMaterial({
  color: 0xef4444, transparent: true, opacity: 0.56, roughness: 0.3, depthWrite: false
});
const ghostEdgeValidMat = new THREE.LineBasicMaterial({ color: 0x15803d, transparent: true, opacity: 0.9 });
const ghostEdgeInvalidMat = new THREE.LineBasicMaterial({ color: 0xb91c1c, transparent: true, opacity: 0.95 });

const ghostMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), ghostValidMat);
const ghostEdges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), ghostEdgeValidMat);
ghostMesh.add(ghostEdges);
ghostMesh.visible = false;
ghostMesh.renderOrder = 10;
scene.add(ghostMesh);

// Hover highlight wireframe box for existing bricks (Erase / Paint / Eyedropper)
const hoverBoxGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
const hoverBoxMat = new THREE.LineBasicMaterial({ color: 0xef4444, depthTest: true });
const hoverHighlight = new THREE.LineSegments(hoverBoxGeo, hoverBoxMat);
hoverHighlight.visible = false;
scene.add(hoverHighlight);

function syncGhostGeometry() {
  const def = BRICK_MAP.get(selectedDefId);
  if (!def) return;
  const { geometry } = getBrickGeometry(def);
  ghostMesh.geometry = geometry;
  ghostEdges.geometry = getGhostEdgesGeometry(def);
}

function getOrientationQuat(rY, tMode) {
  const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rY * Math.PI * 0.5);
  const qTilt = new THREE.Quaternion();
  if (tMode === 1) qTilt.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI * 0.5);
  else if (tMode === 2) qTilt.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
  return qYaw.multiply(qTilt);
}

const _rotMat = new THREE.Matrix4();
function getTransformedLocalBounds(def, quat) {
  const H = def.hPlates * PLATE_H;
  const box = new THREE.Box3(
    new THREE.Vector3(-def.w * 0.5, 0, -def.d * 0.5),
    new THREE.Vector3(def.w * 0.5, H, def.d * 0.5)
  );
  _rotMat.makeRotationFromQuaternion(quat);
  box.applyMatrix4(_rotMat);
  return box;
}

const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
let isPointerOverCanvas = false;
let currentHoverBrick = null;
let currentCandidate = null; // { def, pos, quat, aabbs, valid, reason, isSnot }

function updateOrientationHUD() {
  const deg = (rotY % 4) * 90;
  const tiltLabel = tilt === 0 ? 'Thẳng' : tilt === 1 ? 'Nghiêng 90°' : 'Lật ngược';
  document.getElementById('hud-orient-badge').textContent = `${deg}° | ${tiltLabel}`;
}

let currentHoverBlueprint = null;

function updateGhostAndHover() {
  if (!isPointerOverCanvas) {
    ghostMesh.visible = false;
    hoverHighlight.visible = false;
    currentHoverBrick = null;
    currentHoverBlueprint = null;
    currentCandidate = null;
    return;
  }

  raycaster.setFromCamera(pointerNDC, camera);
  const targets = [...placedBricksGroup.children];
  if (blueprintVisible && blueprintItems.length > 0) {
    for (const bp of blueprintItems) {
      if (!bp.matched) targets.push(bp.guideMesh);
    }
  }
  if (baseplateMesh) targets.push(baseplateMesh);

  const hits = raycaster.intersectObjects(targets, false);
  if (hits.length === 0) {
    ghostMesh.visible = false;
    hoverHighlight.visible = false;
    currentHoverBrick = null;
    currentHoverBlueprint = null;
    currentCandidate = null;
    return;
  }

  const hit = hits[0];
  const hitBrickId = hit.object.userData.brickId;
  currentHoverBrick = hitBrickId ? placedBricks.get(hitBrickId) : null;
  currentHoverBlueprint = hit.object.userData.bpItem || null;

  // Update Hover Highlight in non-build modes
  if (currentMode !== 'build') {
    ghostMesh.visible = false;
    currentCandidate = null;
    if (currentHoverBrick) {
      const box = new THREE.Box3();
      for (const b of currentHoverBrick.aabbs) {
        box.expandByPoint(new THREE.Vector3(b.minX, b.minY, b.minZ));
        box.expandByPoint(new THREE.Vector3(b.maxX, b.maxY, b.maxZ));
      }
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      hoverHighlight.position.copy(center);
      hoverHighlight.scale.set(size.x + 0.04, size.y + 0.04, size.z + 0.04);
      hoverBoxMat.color.set(
        currentMode === 'erase' ? 0xef4444 : currentMode === 'paint' ? 0x0284c7 : 0x9333ea
      );
      hoverHighlight.visible = true;
      const colorSpec = COLOR_MAP.get(currentHoverBrick.colorId);
      setStatusBadge(`${currentHoverBrick.def.name} (${colorSpec ? colorSpec.name : ''})`, 'valid');
    } else if (currentMode === 'eyedropper' && currentHoverBlueprint) {
      const bp = currentHoverBlueprint;
      const colorSpec = COLOR_MAP.get(bp.colorId);
      hoverHighlight.visible = false;
      setStatusBadge(`Mẫu: ${bp.def.name} (${colorSpec ? colorSpec.name : ''})`, 'snot');
    } else {
      hoverHighlight.visible = false;
      setStatusBadge(
        currentMode === 'erase' ? 'Trỏ vào gạch để xóa' :
        currentMode === 'paint' ? 'Trỏ vào gạch để sơn' : 'Trỏ vào gạch để hút mẫu',
        'valid'
      );
    }
    return;
  }

  hoverHighlight.visible = false;
  let def = BRICK_MAP.get(selectedDefId);
  if (!def) return;

  // Compute placement transform
  let pos = new THREE.Vector3();
  let quat = getOrientationQuat(rotY, tilt);
  let isSnot = false;
  let overrideDef = null;
  let overrideColorId = null;
  let blueprintHintText = null;

  if (currentHoverBlueprint) {
    const bp = currentHoverBlueprint;
    const cSpec = COLOR_MAP.get(bp.colorId);
    if (autoMatchBlueprint) {
      overrideDef = bp.def;
      overrideColorId = bp.colorId;
      def = bp.def;
      pos.copy(bp.pos);
      quat.copy(bp.quat);
      blueprintHintText = `Khớp mẫu: ${bp.def.name} (${cSpec ? cSpec.name : ''})`;
    } else {
      pos.copy(bp.pos);
      quat.copy(bp.quat);
      blueprintHintText = `Gợi ý mẫu: ${cSpec ? cSpec.name : ''} · ${bp.def.name}`;
    }
  } else if (hit.object === baseplateMesh) {
    const bounds = getTransformedLocalBounds(def, quat);
    const spanX = bounds.max.x - bounds.min.x;
    const spanZ = bounds.max.z - bounds.min.z;
    const halfW = baseplateW * 0.5;
    const halfD = baseplateD * 0.5;
    const stepX = Math.abs(spanX - Math.round(spanX)) < 0.05 ? 1.0 : 0.5;
    const stepZ = Math.abs(spanZ - Math.round(spanZ)) < 0.05 ? 1.0 : 0.5;
    const minX = stepX === 1.0
      ? (-halfW + Math.round((hit.point.x - spanX * 0.5) + halfW))
      : (-halfW + Math.round(((hit.point.x - spanX * 0.5) + halfW) * 2) / 2);
    const minZ = stepZ === 1.0
      ? (-halfD + Math.round((hit.point.z - spanZ * 0.5) + halfD))
      : (-halfD + Math.round(((hit.point.z - spanZ * 0.5) + halfD) * 2) / 2);

    const clampedMinX = Math.max(-halfW, Math.min(halfW - spanX, minX));
    const clampedMinZ = Math.max(-halfD, Math.min(halfD - spanZ, minZ));
    pos.set(
      clampedMinX - bounds.min.x,
      0 - bounds.min.y,
      clampedMinZ - bounds.min.z
    );
  } else if (currentHoverBrick) {
    const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize();
    const hb = currentHoverBrick;
    const hbFullBox = new THREE.Box3();
    for (const b of hb.aabbs) {
      hbFullBox.expandByPoint(new THREE.Vector3(b.minX, b.minY, b.minZ));
      hbFullBox.expandByPoint(new THREE.Vector3(b.maxX, b.maxY, b.maxZ));
    }

    // Check SNOT side stud snapping first
    if (hb.def.sideStuds && Math.abs(n.y) < 0.35) {
      for (const ss of hb.def.sideStuds) {
        const wNorm = new THREE.Vector3(...ss.normal).applyQuaternion(hb.quat).normalize();
        const wFace = new THREE.Vector3(...ss.facePos).applyQuaternion(hb.quat).add(hb.pos);
        if (wNorm.dot(n) > 0.85 && hit.point.distanceTo(wFace) < 0.85) {
          isSnot = true;
          // Align local +Y to wNorm, spin by rotY around wNorm
          const qBase = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), wNorm);
          const qSpin = new THREE.Quaternion().setFromAxisAngle(wNorm, rotY * Math.PI * 0.5);
          quat = qSpin.multiply(qBase);
          const evenOffset = new THREE.Vector3(
            def.w % 2 === 0 ? 0.5 : 0,
            0,
            def.d % 2 === 0 ? 0.5 : 0
          ).applyQuaternion(quat);
          pos.copy(wFace).add(evenOffset);
          break;
        }
      }
    }

    if (!isSnot) {
      const bounds = getTransformedLocalBounds(def, quat);
      const spanX = bounds.max.x - bounds.min.x;
      const spanZ = bounds.max.z - bounds.min.z;

      // Determine if hit is on top studs/deck or bottom or vertical side
      const hitOnTopStud = hb.def.hasTopStuds && hit.point.y >= hbFullBox.max.y - 0.03;

      if (n.y > 0.8 || hitOnTopStud) {
        // Stack ON TOP (stepped plate height support for stairs/sloped tops!)
        let surfaceY = hbFullBox.max.y;
        if (hb.def.kind === 'stairs' || hb.def.kind === 'arch' || hb.def.kind === 'door_frame' || hb.def.kind === 'corner_l') {
          // Snap to nearest plate below hit.point.y (compensating for stud height)
          const estPlate = Math.round((hit.point.y - (hit.point.y > hbFullBox.max.y - 0.02 ? STUD_H : 0)) / PLATE_H);
          surfaceY = Math.max(0, Math.min(Math.round(hbFullBox.max.y / PLATE_H), estPlate)) * PLATE_H;
        } else {
          surfaceY = Math.round(hbFullBox.max.y / PLATE_H) * PLATE_H;
        }
        // Center-stud support for 2x2 cone with 1x1 parts
        const halfW = baseplateW * 0.5;
        const halfD = baseplateD * 0.5;
        let cx = (-halfW + Math.round((hit.point.x - spanX * 0.5) + halfW)) - bounds.min.x;
        let cz = (-halfD + Math.round((hit.point.z - spanZ * 0.5) + halfD)) - bounds.min.z;
        if (hb.def.centerStud && Math.abs(spanX - 1) < 0.05 && Math.abs(spanZ - 1) < 0.05) {
          cx = (hbFullBox.min.x + hbFullBox.max.x) * 0.5;
          cz = (hbFullBox.min.z + hbFullBox.max.z) * 0.5;
        }
        pos.set(cx, surfaceY - bounds.min.y, cz);
      } else if (n.y < -0.8) {
        // Stack UNDERNEATH overhanging brick
        const halfW = baseplateW * 0.5;
        const halfD = baseplateD * 0.5;
        const ceilingY = Math.round(hbFullBox.min.y / PLATE_H) * PLATE_H;
        const cx = (-halfW + Math.round((hit.point.x - spanX * 0.5) + halfW)) - bounds.min.x;
        const cz = (-halfD + Math.round((hit.point.z - spanZ * 0.5) + halfD)) - bounds.min.z;
        pos.set(cx, ceilingY - bounds.max.y, cz);
      } else {
        // Side placement flush against hit face
        const halfW = baseplateW * 0.5;
        const halfD = baseplateD * 0.5;
        let minX, minZ;
        if (Math.abs(n.x) >= Math.abs(n.z)) {
          const edgeX = -halfW + Math.round(hit.point.x + halfW);
          minX = n.x > 0 ? edgeX : edgeX - spanX;
          minZ = -halfD + Math.round((hit.point.z - spanZ * 0.5) + halfD);
        } else {
          const edgeZ = -halfD + Math.round(hit.point.z + halfD);
          minZ = n.z > 0 ? edgeZ : edgeZ - spanZ;
          minX = -halfW + Math.round((hit.point.x - spanX * 0.5) + halfW);
        }
        // Smart vertical Y alignment on side clicks
        const hitBrickBottomPlate = Math.round(hbFullBox.min.y / PLATE_H);
        const hitBrickHeightPlates = Math.round((hbFullBox.max.y - hbFullBox.min.y) / PLATE_H);
        let minYPlates;
        if (hitBrickHeightPlates <= 3) {
          minYPlates = hitBrickBottomPlate;
        } else {
          minYPlates = Math.max(0, Math.floor((hit.point.y + 0.02) / PLATE_H));
        }
        pos.set(minX - bounds.min.x, minYPlates * PLATE_H - bounds.min.y, minZ - bounds.min.z);
      }
    }
  }

  const aabbs = computeWorldAABBs(def, pos, quat);
  const status = checkPlacementValid(aabbs);
  currentCandidate = {
    def, pos, quat, aabbs,
    valid: status.valid,
    reason: status.reason,
    isSnot,
    colorId: overrideColorId || selectedColorId
  };

  const { geometry } = getBrickGeometry(def);
  if (ghostMesh.geometry !== geometry) {
    ghostMesh.geometry = geometry;
    ghostEdges.geometry = getGhostEdgesGeometry(def);
  }
  ghostMesh.position.copy(pos);
  ghostMesh.quaternion.copy(quat);
  ghostMesh.material = status.valid ? ghostValidMat : ghostInvalidMat;
  ghostEdges.material = status.valid ? ghostEdgeValidMat : ghostEdgeInvalidMat;
  ghostMesh.visible = true;

  if (blueprintHintText && status.valid) {
    setStatusBadge(blueprintHintText, 'snot');
  } else if (isSnot && status.valid) {
    setStatusBadge('Gắn ngang SNOT hợp lệ', 'snot');
  } else {
    setStatusBadge(status.reason, status.valid ? 'valid' : 'invalid');
  }
}

function setStatusBadge(text, type) {
  const el = document.getElementById('hud-status-badge');
  el.textContent = text;
  el.className = `hud-badge ${type}`;
}

// =========================================================================
// 10. BRICK INSTANTIATION, UNDO / REDO & ACTIONS
// =========================================================================
const undoStack = [];
const redoStack = [];

function createBrickMesh(def, colorId, pos, quat, brickId) {
  const { geometry, multiMatIndices } = getBrickGeometry(def);
  const primaryMat = getMaterial(colorId);
  let mat = primaryMat;
  if (multiMatIndices) {
    const accentMat = def.multiMaterial === 'glass' ? WINDOW_GLASS_MAT : RUBBER_TIRE_MAT;
    mat = multiMatIndices.map(idx => (idx === 0 ? primaryMat : accentMat));
  }
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.copy(pos);
  mesh.quaternion.copy(quat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  mesh.userData.brickId = brickId;
  mesh.name = `${def.id}_${brickId}`;
  return mesh;
}

function addBrickInternal(snapshot) {
  const def = BRICK_MAP.get(snapshot.defId);
  if (!def) return null;
  const pos = new THREE.Vector3(...snapshot.pos);
  const quat = new THREE.Quaternion(...snapshot.quat);
  const aabbs = computeWorldAABBs(def, pos, quat);
  const id = snapshot.id || nextBrickId++;
  if (id >= nextBrickId) nextBrickId = id + 1;

  const mesh = createBrickMesh(def, snapshot.colorId, pos, quat, id);
  placedBricksGroup.add(mesh);
  const cellKeys = addToSpatialGrid(id, aabbs);
  const record = {
    id,
    defId: def.id,
    def,
    colorId: snapshot.colorId,
    pos,
    quat,
    aabbs,
    cellKeys,
    mesh
  };
  placedBricks.set(id, record);
  markShadowDirty();
  updateBrickCount();
  syncBlueprintMatches();
  return record;
}

function removeBrickInternal(id) {
  const rec = placedBricks.get(id);
  if (!rec) return null;
  placedBricksGroup.remove(rec.mesh);
  removeFromSpatialGrid(id, rec.cellKeys);
  placedBricks.delete(id);
  markShadowDirty();
  updateBrickCount();
  syncBlueprintMatches();
  return makeSnapshot(rec);
}

function paintBrickInternal(id, colorId) {
  const rec = placedBricks.get(id);
  if (!rec) return;
  rec.colorId = colorId;
  const primaryMat = getMaterial(colorId);
  if (Array.isArray(rec.mesh.material)) {
    rec.mesh.material[0] = primaryMat;
  } else {
    rec.mesh.material = primaryMat;
  }
  markShadowDirty();
}

function makeSnapshot(rec) {
  return {
    id: rec.id,
    defId: rec.defId,
    colorId: rec.colorId,
    pos: [rec.pos.x, rec.pos.y, rec.pos.z],
    quat: [rec.quat.x, rec.quat.y, rec.quat.z, rec.quat.w]
  };
}

function pushAction(action) {
  undoStack.push(action);
  redoStack.length = 0;
  updateHistoryButtons();
}

function syncBaseplateControlsUI() {
  const deskSel = document.getElementById('baseplate-size');
  const customGrp = document.getElementById('bp-custom-group');
  const key = `${baseplateW}x${baseplateD}`;
  const isPreset = key === '16x16' || key === '32x32' || key === '48x48';
  deskSel.value = isPreset ? key : 'custom';
  const customOpt = deskSel.querySelector('option[value="custom"]');
  if (customOpt) customOpt.textContent = isPreset ? 'Tùy chỉnh…' : `Tùy chỉnh (${key})`;
  customGrp.classList.toggle('visible', !isPreset);
  document.getElementById('bp-w-input').value = String(baseplateW);
  document.getElementById('bp-d-input').value = String(baseplateD);
  document.getElementById('mob-bp-w').value = String(baseplateW);
  document.getElementById('mob-bp-d').value = String(baseplateD);
  document.querySelectorAll('.mob-bp-preset').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.bp === key);
  });
}

function applyBaseplateSize(rawW, rawD, recordUndo = true) {
  const newW = Math.max(4, Math.min(80, Math.round(Number(rawW) || 32)));
  const newD = Math.max(4, Math.min(80, Math.round(Number(rawD) || 32)));
  if (newW === baseplateW && newD === baseplateD) {
    syncBaseplateControlsUI();
    return;
  }
  const oldW = baseplateW;
  const oldD = baseplateD;
  const halfW = newW * 0.5;
  const halfD = newD * 0.5;
  const removedBricks = [];
  for (const rec of Array.from(placedBricks.values())) {
    const out = rec.aabbs.some(b =>
      b.minX < -halfW - 0.03 || b.maxX > halfW + 0.03 ||
      b.minZ < -halfD - 0.03 || b.maxZ > halfD + 0.03
    );
    if (out) {
      const snap = removeBrickInternal(rec.id);
      if (snap) removedBricks.push(snap);
    }
  }
  baseplateW = newW;
  baseplateD = newD;
  rebuildBaseplate();
  syncBaseplateControlsUI();
  if (recordUndo) pushAction({ type: 'resize', oldW, oldD, newW, newD, removedBricks });
  setCameraPreset('iso');
}

function performUndo() {
  const act = undoStack.pop();
  if (!act) return;
  if (act.type === 'add') {
    removeBrickInternal(act.brick.id);
  } else if (act.type === 'batchAdd') {
    for (let i = act.bricks.length - 1; i >= 0; i--) removeBrickInternal(act.bricks[i].id);
  } else if (act.type === 'remove') {
    addBrickInternal(act.brick);
  } else if (act.type === 'batchRemove') {
    for (const snap of act.bricks) addBrickInternal(snap);
  } else if (act.type === 'paint') {
    paintBrickInternal(act.id, act.oldColorId);
  } else if (act.type === 'batchPaint') {
    for (const c of act.changes) paintBrickInternal(c.id, c.oldColorId);
  } else if (act.type === 'clear') {
    for (const snap of act.bricks) addBrickInternal(snap);
  } else if (act.type === 'resize') {
    baseplateW = act.oldW;
    baseplateD = act.oldD;
    syncBaseplateControlsUI();
    rebuildBaseplate();
    for (const snap of act.removedBricks) addBrickInternal(snap);
  }
  redoStack.push(act);
  updateHistoryButtons();
  updateGhostAndHover();
}

function performRedo() {
  const act = redoStack.pop();
  if (!act) return;
  if (act.type === 'add') {
    addBrickInternal(act.brick);
  } else if (act.type === 'batchAdd') {
    for (const snap of act.bricks) addBrickInternal(snap);
  } else if (act.type === 'remove') {
    removeBrickInternal(act.brick.id);
  } else if (act.type === 'batchRemove') {
    for (const snap of act.bricks) removeBrickInternal(snap.id);
  } else if (act.type === 'paint') {
    paintBrickInternal(act.id, act.newColorId);
  } else if (act.type === 'batchPaint') {
    for (const c of act.changes) paintBrickInternal(c.id, c.newColorId);
  } else if (act.type === 'clear') {
    for (const snap of act.bricks) removeBrickInternal(snap.id);
  } else if (act.type === 'resize') {
    baseplateW = act.newW;
    baseplateD = act.newD;
    syncBaseplateControlsUI();
    for (const snap of act.removedBricks) removeBrickInternal(snap.id);
    rebuildBaseplate();
  }
  undoStack.push(act);
  updateHistoryButtons();
  updateGhostAndHover();
}

function updateHistoryButtons() {
  const noUndo = undoStack.length === 0;
  const noRedo = redoStack.length === 0;
  document.getElementById('btn-undo').disabled = noUndo;
  document.getElementById('btn-redo').disabled = noRedo;
  document.getElementById('mob-undo').disabled = noUndo;
  document.getElementById('mob-redo').disabled = noRedo;
}

function updateBrickCount() {
  const countStr = String(placedBricks.size);
  document.getElementById('brick-count').textContent = countStr;
  document.getElementById('mob-brick-count').textContent = countStr;
}

function handlePlaceBrick() {
  if (!currentCandidate) return;
  if (!currentCandidate.valid) {
    setStatusBadge(currentCandidate.reason, 'invalid');
    return;
  }
  const snapshot = {
    id: nextBrickId++,
    defId: currentCandidate.def.id,
    colorId: currentCandidate.colorId || selectedColorId,
    pos: [currentCandidate.pos.x, currentCandidate.pos.y, currentCandidate.pos.z],
    quat: [currentCandidate.quat.x, currentCandidate.quat.y, currentCandidate.quat.z, currentCandidate.quat.w]
  };
  addBrickInternal(snapshot);
  pushAction({ type: 'add', brick: snapshot });
  updateGhostAndHover();
}

function handleEraseBrick(brick) {
  if (!brick) return;
  const snap = removeBrickInternal(brick.id);
  if (snap) pushAction({ type: 'remove', brick: snap });
  updateGhostAndHover();
}

function handlePaintBrick(brick) {
  if (!brick || brick.colorId === selectedColorId) return;
  const oldColorId = brick.colorId;
  paintBrickInternal(brick.id, selectedColorId);
  pushAction({ type: 'paint', id: brick.id, oldColorId, newColorId: selectedColorId });
}

function handleEyedropper(brick) {
  const target = brick || currentHoverBlueprint;
  if (!target) return;
  selectBrickDef(target.defId);
  selectColor(target.colorId);
  setMode('build');
}

// =========================================================================
// 11. CUSTOM BRICK GENERATOR
// =========================================================================
const customBrickSpecs = []; // stored for JSON serialization

function createCustomBrick(w, d, hPlates, kind, silent = false) {
  w = Math.max(1, Math.min(12, Math.round(w)));
  d = Math.max(1, Math.min(12, Math.round(d)));
  hPlates = Math.max(1, Math.min(12, Math.round(hPlates)));
  const id = `custom_${kind}_${w}x${d}x${hPlates}`;
  if (!BRICK_MAP.has(id)) {
    const kindLabel = kind === 'brick' ? 'Gạch' : kind === 'plate' ? 'Tấm' : kind === 'tile' ? 'Trơn' : 'Vát';
    const def = {
      id,
      name: `${kindLabel} ${w}×${d} (${hPlates}p)`,
      category: 'custom',
      kind,
      w, d, hPlates,
      topRows: kind === 'slope' ? Math.max(1, Math.floor(d * 0.4)) : undefined,
      hasTopStuds: kind !== 'tile',
      isCustom: true
    };
    registerBrick(def);
    customBrickSpecs.push({ id, w, d, hPlates, kind });
  }
  renderBrickCatalog();
  selectBrickDef(id);
  return id;
}

// =========================================================================
// 12. SAVE / LOAD (.JSON), SCREENSHOT (.PNG), EXPORT (.GLB) & DEMO MODEL
// =========================================================================
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function exportNativeOrWebFile(filename, data, mimeType, isBase64 = false) {
  if (Capacitor.isNativePlatform()) {
    try {
      const writeOpts = {
        path: filename,
        data,
        directory: Directory.Documents
      };
      if (!isBase64) writeOpts.encoding = Encoding.UTF8;
      await Filesystem.writeFile(writeOpts);
      const { uri } = await Filesystem.getUri({
        path: filename,
        directory: Directory.Documents
      });
      await Share.share({
        title: filename,
        url: uri,
        dialogTitle: `Lưu / Chia sẻ ${filename}`
      });
      return;
    } catch (err) {
      console.error('Native export error:', err);
    }
  }

  let blob;
  if (isBase64) {
    const bin = atob(data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    blob = new Blob([bytes], { type: mimeType });
  } else {
    blob = new Blob([data], { type: mimeType });
  }
  downloadBlob(blob, filename);
}

function buildCurrentSavePayload(customTitle) {
  return {
    version: 2,
    title: customTitle || `Mô hình LEGO (${placedBricks.size} khối)`,
    updatedAt: Date.now(),
    baseplateW,
    baseplateD,
    baseplateSize: baseplateW === baseplateD ? baseplateW : undefined,
    baseplateColor,
    showGrid,
    customBricks: customBrickSpecs,
    bricks: Array.from(placedBricks.values()).map(makeSnapshot)
  };
}

function saveJSON() {
  const jsonText = JSON.stringify(buildCurrentSavePayload(), null, 2);
  exportNativeOrWebFile(`lego-model-${Date.now()}.json`, jsonText, 'application/json', false);
}

// On-Device Saved Models Manager (Capacitor Documents + LocalStorage)
const LOCAL_SAVES_KEY = 'lego_builder_ios_saves_v1';

async function listDeviceSaves() {
  let localMap = {};
  try {
    localMap = JSON.parse(localStorage.getItem(LOCAL_SAVES_KEY) || '{}');
  } catch {
    localMap = {};
  }
  if (Capacitor.isNativePlatform()) {
    try {
      await Filesystem.mkdir({ path: 'lego-saves', directory: Directory.Documents, recursive: true }).catch(() => {});
      const res = await Filesystem.readdir({ path: 'lego-saves', directory: Directory.Documents });
      for (const entry of res.files) {
        const name = typeof entry === 'string' ? entry : entry.name;
        if (!name.endsWith('.json')) continue;
        const id = name.replace(/\.json$/, '');
        if (!localMap[id]) {
          const fileRes = await Filesystem.readFile({
            path: `lego-saves/${name}`,
            directory: Directory.Documents,
            encoding: Encoding.UTF8
          });
          const parsed = JSON.parse(fileRes.data);
          localMap[id] = parsed;
        }
      }
    } catch {}
  }
  return Object.entries(localMap)
    .map(([id, data]) => ({ id, data }))
    .sort((a, b) => (b.data.updatedAt || 0) - (a.data.updatedAt || 0));
}

async function saveToDeviceSlot(title) {
  const cleanTitle = (title || '').trim() || `Công trình ${new Date().toLocaleTimeString('vi-VN')}`;
  const id = `model_${Date.now()}`;
  const payload = buildCurrentSavePayload(cleanTitle);
  const jsonText = JSON.stringify(payload);

  try {
    const localMap = JSON.parse(localStorage.getItem(LOCAL_SAVES_KEY) || '{}');
    localMap[id] = payload;
    localStorage.setItem(LOCAL_SAVES_KEY, JSON.stringify(localMap));
  } catch {}

  if (Capacitor.isNativePlatform()) {
    try {
      await Filesystem.mkdir({ path: 'lego-saves', directory: Directory.Documents, recursive: true }).catch(() => {});
      await Filesystem.writeFile({
        path: `lego-saves/${id}.json`,
        data: jsonText,
        directory: Directory.Documents,
        encoding: Encoding.UTF8
      });
    } catch {}
  }
  renderDeviceSavesList();
}

async function deleteDeviceSlot(id) {
  try {
    const localMap = JSON.parse(localStorage.getItem(LOCAL_SAVES_KEY) || '{}');
    delete localMap[id];
    localStorage.setItem(LOCAL_SAVES_KEY, JSON.stringify(localMap));
  } catch {}

  if (Capacitor.isNativePlatform()) {
    try {
      await Filesystem.deleteFile({ path: `lego-saves/${id}.json`, directory: Directory.Documents });
    } catch {}
  }
  renderDeviceSavesList();
}

async function renderDeviceSavesList() {
  const listEl = document.getElementById('device-saves-list');
  const entries = await listDeviceSaves();
  if (entries.length === 0) {
    listEl.innerHTML = `<div style="text-align:center; padding:24px 8px; color:var(--text-muted); font-size:12px;">
      Chưa có mô hình nào được lưu trên máy.<br/>Nhập tên ở trên và bấm <strong>Lưu mô hình hiện tại</strong>.
    </div>`;
    return;
  }
  listEl.innerHTML = '';
  for (const { id, data } of entries) {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:8px; padding:10px; border:1px solid var(--panel-border); border-radius:10px; background:#f8fafc;';
    const count = Array.isArray(data.bricks) ? data.bricks.length : 0;
    const dateStr = data.updatedAt ? new Date(data.updatedAt).toLocaleString('vi-VN') : '';
    row.innerHTML = `
      <div style="min-width:0; flex:1;">
        <div class="save-title" style="font-weight:700; font-size:13px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;"></div>
        <div style="font-size:11px; color:var(--text-muted);">${count} khối · ${dateStr}</div>
      </div>
      <div style="display:flex; gap:6px; flex-shrink:0;">
        <button class="btn btn-primary" data-act="open">Mở</button>
        <button class="btn btn-outline" data-act="share">Chia sẻ</button>
        <button class="btn btn-danger-soft" data-act="del">Xóa</button>
      </div>
    `;
    row.querySelector('.save-title').textContent = data.title || id;
    row.querySelector('[data-act="open"]').addEventListener('click', () => {
      loadJSONObject(data);
      closeAllModals();
    });
    row.querySelector('[data-act="share"]').addEventListener('click', () => {
      exportNativeOrWebFile(`${(data.title || id).replace(/[^a-zA-Z0-9_-]/g, '_')}.json`, JSON.stringify(data, null, 2), 'application/json', false);
    });
    row.querySelector('[data-act="del"]').addEventListener('click', () => deleteDeviceSlot(id));
    listEl.appendChild(row);
  }
}

function loadJSONObject(data) {
  if (!data || !Array.isArray(data.bricks)) {
    setStatusBadge('File JSON không hợp lệ', 'invalid');
    return;
  }
  clearSceneAll(false);
  clearBlueprint();
  if (Array.isArray(data.customBricks)) {
    for (const cb of data.customBricks) {
      createCustomBrick(cb.w, cb.d, cb.hPlates, cb.kind, true);
    }
  }
  if (Number.isFinite(data.baseplateW) && Number.isFinite(data.baseplateD)) {
    baseplateW = Math.max(4, Math.min(80, Math.round(data.baseplateW)));
    baseplateD = Math.max(4, Math.min(80, Math.round(data.baseplateD)));
  } else if (Number.isFinite(data.baseplateSize)) {
    baseplateW = Math.max(4, Math.min(80, Math.round(data.baseplateSize)));
    baseplateD = baseplateW;
  }
  syncBaseplateControlsUI();
  if (data.baseplateColor) {
    baseplateColor = data.baseplateColor;
    document.getElementById('baseplate-color').value = baseplateColor;
    document.getElementById('mob-baseplate-color').value = baseplateColor;
  }
  if (typeof data.showGrid === 'boolean') {
    showGrid = data.showGrid;
    document.getElementById('btn-grid').classList.toggle('active', showGrid);
    const mg = document.getElementById('mob-btn-grid');
    mg.classList.toggle('active', showGrid);
    mg.textContent = showGrid ? 'Lưới: Đang bật' : 'Lưới: Đang tắt';
  }
  rebuildBaseplate();
  for (const snap of data.bricks) {
    addBrickInternal(snap);
  }
  undoStack.length = 0;
  redoStack.length = 0;
  updateHistoryButtons();
  frameModelCamera(data.bricks);
}

function takeScreenshot() {
  const wasGhostVisible = ghostMesh.visible;
  const wasHoverVisible = hoverHighlight.visible;
  ghostMesh.visible = false;
  hoverHighlight.visible = false;
  if (shadowDirty) {
    renderer.shadowMap.needsUpdate = true;
    shadowDirty = false;
  }
  renderer.render(scene, camera);
  const dataUrl = renderer.domElement.toDataURL('image/png');
  ghostMesh.visible = wasGhostVisible;
  hoverHighlight.visible = wasHoverVisible;
  const base64Png = dataUrl.split(',')[1];
  exportNativeOrWebFile(`lego-snapshot-${Date.now()}.png`, base64Png, 'image/png', true);
}

function exportGLB() {
  if (placedBricks.size === 0) {
    setStatusBadge('Chưa có gạch để xuất .GLB', 'invalid');
    return;
  }
  const exporter = new GLTFExporter();
  exporter.parse(
    placedBricksGroup,
    (result) => {
      if (result instanceof ArrayBuffer) {
        const base64Glb = arrayBufferToBase64(result);
        exportNativeOrWebFile(`lego-model-${Date.now()}.glb`, base64Glb, 'model/gltf-binary', true);
      }
    },
    (err) => {
      console.error('GLB Export Error:', err);
      setStatusBadge('Lỗi xuất .GLB', 'invalid');
    },
    { binary: true }
  );
}

function clearSceneAll(recordUndo = true) {
  if (placedBricks.size === 0) return;
  const snaps = Array.from(placedBricks.values()).map(makeSnapshot);
  for (const s of snaps) removeBrickInternal(s.id);
  if (recordUndo) pushAction({ type: 'clear', bricks: snaps });
  updateGhostAndHover();
}

// =========================================================================
// 12B. BUILT-IN ANIME / GUNDAM PRESETS & IMAGE-TO-LEGO CONVERTER
// =========================================================================
function makeModelBuilder() {
  const items = [];
  const boxes = [];
  const add = (defId, colorId, minX, minPlateY, minZ, rY = 0, tMode = 0) => {
    const def = BRICK_MAP.get(defId);
    if (!def) return;
    const quat = getOrientationQuat(rY, tMode);
    const bounds = getTransformedLocalBounds(def, quat);
    const pos = new THREE.Vector3(
      minX - bounds.min.x,
      minPlateY * PLATE_H - bounds.min.y,
      minZ - bounds.min.z
    );
    const aabbs = computeWorldAABBs(def, pos, quat);
    for (const ba of aabbs) {
      for (const bb of boxes) {
        if (aabbOverlap(ba, bb, 0.02)) return;
      }
    }
    for (const ba of aabbs) boxes.push(ba);
    items.push({
      defId, colorId,
      pos: [pos.x, pos.y, pos.z],
      quat: [quat.x, quat.y, quat.z, quat.w]
    });
  };
  const addSlices = (layers, charMap, originX, originZ) => {
    // layers: [{ yBrick, rows: [string, ...] }] (rows ordered back -> front along Z)
    for (const layer of layers) {
      const yPlate = layer.yBrick * 3;
      for (let rz = 0; rz < layer.rows.length; rz++) {
        const row = layer.rows[rz];
        let x = 0;
        while (x < row.length) {
          const ch = row[x];
          const colorId = charMap[ch];
          if (!colorId) { x++; continue; }
          let run = 1;
          while (x + run < row.length && row[x + run] === ch && run < 4) run++;
          const defId = run === 4 ? 'brick_1x4' : run === 3 ? 'brick_1x3' : run === 2 ? 'brick_1x2' : 'brick_1x1';
          add(defId, colorId, originX + x, yPlate, originZ + rz, 1);
          x += run;
        }
      }
    }
  };
  return { items, add, addSlices };
}

function buildGundamRX78() {
  const b = makeModelBuilder();
  const C = { W: 's_white', B: 's_blue', R: 's_red', Y: 's_yellow', G: 's_dgray', K: 's_black', E: 'g_amber', L: 's_lgray' };
  // Feet & Legs (X: -5..4, Z: -2..1)
  b.addSlices([
    { yBrick: 0, rows: ['..RRR..RRR', '..RRR..RRR', '..RRR..RRR'] },
    { yBrick: 1, rows: ['..WWW..WWW', '..WWW..WWW'] },
    { yBrick: 2, rows: ['..WWW..WWW', '..WGW..WGW'] },
    { yBrick: 3, rows: ['..WWWWWWWW', '..WWWRRWWW'] },
    { yBrick: 4, rows: ['..WWYYYYWW', '..WWRYYRWW'] },
    // Torso & Arms
    { yBrick: 5, rows: ['WWBBBBBBWW', 'WWBBBBBBWW', 'WWBYBBYBWW'] },
    { yBrick: 6, rows: ['WWBBBBBBWW', 'WWBBRRBBWW', 'WWBYBBYBWW'] },
    { yBrick: 7, rows: ['WWBBBBBBWW', 'WWWWWWWWWW', 'WWWWWWWWWW'] },
    // Neck & Collar
    { yBrick: 8, rows: ['....GG....', '...WYYW...'] },
    // Gundam Head
    { yBrick: 9, rows: ['...WWWW...', '..WWWWWW..', '..WWWRWW..'] },
    { yBrick: 10, rows: ['..WWWWWW..', '..WKKKKW..', '..WKEEKW..'] },
    { yBrick: 11, rows: ['..WWWWWW..', '..WWWRWW..', '..WWWRWW..'] },
    { yBrick: 12, rows: ['...WWWW...', '..YWWWWY..'] },
    { yBrick: 13, rows: ['.YY....YY.', 'YYY....YYY'] }
  ], C, -5, -1);
  // Shoulder Pauldrons
  b.add('slope45_1x2', 's_white', -5, 24, 0, 1);
  b.add('slope45_1x2', 's_white', 3, 24, 0, 3);
  // Backpack & Beam Sabers
  b.add('brick_2x4', 's_dgray', -2, 18, -3, 1);
  b.add('cyl_1x1', 's_white', -2, 24, -3);
  b.add('cyl_1x1', 't_red', -2, 27, -3);
  b.add('cyl_1x1', 'g_pink', -2, 30, -3);
  b.add('cyl_1x1', 's_white', 1, 24, -3);
  b.add('cyl_1x1', 't_red', 1, 27, -3);
  b.add('cyl_1x1', 'g_pink', 1, 30, -3);
  // Shield on Right/Left Arm
  b.add('plate_1x4', 's_red', -6, 15, -1, 1);
  b.add('brick_1x4', 's_red', -6, 16, -1, 1);
  b.add('plate_1x2', 's_yellow', -6, 19, 0, 1);
  // Beam Rifle
  b.add('brick_1x3', 's_dgray', 5, 15, 1);
  b.add('cyl_1x1', 's_dgray', 5, 15, 4);
  return { items: b.items, minW: 32, minD: 32 };
}

function buildZakuRed() {
  const b = makeModelBuilder();
  const C = { R: 's_red', D: 's_dred', G: 's_dgray', K: 's_black', P: 'g_pink', O: 's_orange' };
  b.addSlices([
    { yBrick: 0, rows: ['..DDD..DDD', '..RRR..RRR', '..RRR..RRR'] },
    { yBrick: 1, rows: ['..RRR..RRR', '..RRR..RRR'] },
    { yBrick: 2, rows: ['..RRR..RRR', '..DKD..DKD'] },
    { yBrick: 3, rows: ['..DDDDDDDD', '..DRRRRRRD'] },
    { yBrick: 4, rows: ['..DDDDDDDD', '..DDGKKGDD'] },
    { yBrick: 5, rows: ['RRDDDDDDRR', 'RRDDKKDDRR', 'RRDDKKDDRR'] },
    { yBrick: 6, rows: ['RRDDDDDDRR', 'RRRDDDDDRR', 'RRROOORRRR'] },
    { yBrick: 7, rows: ['..DDDDDD..', '..RRRRRR..'] },
    { yBrick: 8, rows: ['...RRRR...', '..RRRRRR..', '..RKKKKR..'] },
    { yBrick: 9, rows: ['...RRRR...', '..RKKKKR..', '..RKPKKR..'] },
    { yBrick: 10, rows: ['...DDDD...', '..DDDDDD..'] }
  ], C, -5, -1);
  // Spiked Shoulder & Commander Fin
  b.add('cone_1x1', 's_red', -5, 21, 0);
  b.add('cone_1x1', 's_dred', -4, 21, 0);
  b.add('slope_cheese_1x1', 's_orange', 0, 33, 0);
  b.add('brick_2x4', 's_dgray', -2, 15, -2, 1);
  b.add('plate_1x4', 's_dred', 5, 15, -1, 1);
  b.add('brick_1x4', 's_dred', 5, 16, -1, 1);
  return { items: b.items, minW: 32, minD: 32 };
}

function buildDoraemon() {
  const b = makeModelBuilder();
  const C = { B: 's_azur', W: 's_white', R: 's_red', Y: 's_yellow', K: 's_black' };
  b.addSlices([
    { yBrick: 0, rows: ['.WWW..WWW.', '.WWW..WWW.'] },
    { yBrick: 1, rows: ['.BBBBBBBB.', '.BWWWWWWB.'] },
    { yBrick: 2, rows: ['.BBBBBBBB.', '.BWWWWWWB.'] },
    { yBrick: 3, rows: ['WBBBBBBBBW', 'WBWWWWWWBW'] },
    { yBrick: 4, rows: ['.RRRRRRRR.', '.RRRYRRRR.'] },
    { yBrick: 5, rows: ['.BBBBBBBB.', '.BWWWWWWB.'] },
    { yBrick: 6, rows: ['.BBBBBBBB.', '.WWWWWWWW.'] },
    { yBrick: 7, rows: ['.BBBBBBBB.', '.WWWRRWWW.'] },
    { yBrick: 8, rows: ['.BBBBBBBB.', '.WWKWWKWW.'] },
    { yBrick: 9, rows: ['.BBBBBBBB.', '.BBBBBBBB.'] },
    { yBrick: 10, rows: ['..BBBBBB..', '..BBBBBB..'] }
  ], C, -5, -1);
  return { items: b.items, minW: 32, minD: 32 };
}

function buildPikachu() {
  const b = makeModelBuilder();
  const C = { Y: 's_yellow', B: 's_brown', R: 's_red', K: 's_black', W: 's_white' };
  b.addSlices([
    { yBrick: 0, rows: ['.YY....YY.', '.YYY..YYY.'] },
    { yBrick: 1, rows: ['.YYYYYYYY.', '.YYYYYYYY.'] },
    { yBrick: 2, rows: ['.YYBBBBYY.', '.YYYYYYYY.'] },
    { yBrick: 3, rows: ['.YYYYYYYY.', 'YYYYYYYYYY'] },
    { yBrick: 4, rows: ['.YYBBBBYY.', '.YYYYYYYY.'] },
    { yBrick: 5, rows: ['.YYYYYYYY.', '.RYYYYYYR.'] },
    { yBrick: 6, rows: ['.YYYYYYYY.', '.YYYYYYYY.'] },
    { yBrick: 7, rows: ['.YYYYYYYY.', '.YKYYYYKY.'] },
    { yBrick: 8, rows: ['.YYYYYYYY.', '.YYYYYYYY.'] },
    { yBrick: 9, rows: ['.YY....YY.', '.YY....YY.'] },
    { yBrick: 10, rows: ['.KK....KK.', '.KK....KK.'] }
  ], C, -5, -1);
  // Lightning Tail at back
  b.add('brick_1x1', 's_brown', 0, 3, -2);
  b.add('brick_1x2', 's_yellow', 0, 6, -2, 1);
  b.add('brick_1x2', 's_yellow', 1, 9, -2, 1);
  b.add('brick_1x3', 's_yellow', 2, 12, -2, 1);
  return { items: b.items, minW: 32, minD: 32 };
}

function buildTotoro() {
  const b = makeModelBuilder();
  const C = { G: 's_lgray', D: 's_dgray', T: 's_tan', K: 's_black', W: 's_white', L: 's_green' };
  b.addSlices([
    { yBrick: 0, rows: ['.GGGGGGGG.', '.GTTTTTTG.'] },
    { yBrick: 1, rows: ['GGGGGGGGGG', 'GGTTTTTTGG'] },
    { yBrick: 2, rows: ['GGGGGGGGGG', 'GTTDTTDTTG'] },
    { yBrick: 3, rows: ['GGGGGGGGGG', 'GGTTTTTTGG'] },
    { yBrick: 4, rows: ['GGGGGGGGGG', 'GTDTDTDTDG'] },
    { yBrick: 5, rows: ['.GGGGGGGG.', '.GGGGGGGG.'] },
    { yBrick: 6, rows: ['.GGGGGGGG.', '.GWKGGKWG.'] },
    { yBrick: 7, rows: ['..GGGGGG..', '..GGGGGG..'] },
    { yBrick: 8, rows: ['..G....G..', '..G.LL.G..'] }
  ], C, -5, -1);
  b.add('cone_1x1', 's_lgray', -3, 27, 0);
  b.add('cone_1x1', 's_lgray', 2, 27, 0);
  b.add('plate_1x2', 's_green', -1, 27, 0, 1);
  return { items: b.items, minW: 32, minD: 32 };
}

function buildTanjiro() {
  const b = makeModelBuilder();
  const C = { G: 's_green', K: 's_black', P: 's_peach', R: 's_dred', W: 's_white', M: 'm_silver' };
  b.addSlices([
    { yBrick: 0, rows: ['.KK....KK.', '.WW....WW.'] },
    { yBrick: 1, rows: ['.KK....KK.', '.KK....KK.'] },
    { yBrick: 2, rows: ['.GKGKKGKG.', '.KGKWWKGK.'] },
    { yBrick: 3, rows: ['.KGKWWKGK.', '.GKGKKGKG.'] },
    { yBrick: 4, rows: ['GGKGKKGKGG', 'KKGKWWKGKK'] },
    { yBrick: 5, rows: ['KKGKWWKGKK', 'GGKGKKGKGG'] },
    { yBrick: 6, rows: ['...PPPP...', '..PPPPPP..'] },
    { yBrick: 7, rows: ['..RKKKKR..', '..PKPPKP..'] },
    { yBrick: 8, rows: ['..RRRRRR..', '..PPPRPP..'] },
    { yBrick: 9, rows: ['..RKRKRK..', '..RKRKRK..'] }
  ], C, -5, -1);
  // Nichirin Sword
  b.add('brick_1x1', 's_black', 5, 12, 0);
  b.add('brick_1x1', 's_yellow', 5, 15, 0);
  b.add('brick_1x1', 'm_silver', 5, 18, 0);
  b.add('brick_1x1', 'm_silver', 5, 21, 0);
  b.add('brick_1x1', 'm_silver', 5, 24, 0);
  return { items: b.items, minW: 32, minD: 32 };
}

function buildCottageCar() {
  const b = makeModelBuilder();
  const place = b.add;
  place('plate_6x6', 's_tan', -6, 0, -4);
  place('plate_6x6', 's_tan', 0, 0, -4);
  place('brick_1x1', 's_white', -6, 1, 1);
  place('brick_1x1', 's_white', -6, 4, 1);
  place('window_1x2', 's_brown', -5, 1, 1);
  place('brick_1x1', 's_white', -3, 1, 1);
  place('brick_1x1', 's_white', -3, 4, 1);
  place('door_frame_1x4', 's_brown', -2, 1, 1);
  place('brick_1x1', 's_white', 2, 1, 1);
  place('brick_1x1', 's_white', 2, 4, 1);
  place('window_1x2', 's_brown', 3, 1, 1);
  place('brick_1x1', 's_white', 5, 1, 1);
  place('brick_1x1', 's_white', 5, 4, 1);
  place('brick_1x4', 's_white', -6, 7, 1);
  place('brick_1x4', 's_white', 2, 7, 1);
  for (const py of [1, 4, 7]) {
    place('brick_1x6', 's_white', -6, py, -4);
    place('brick_1x6', 's_white', 0, py, -4);
    place('brick_1x4', 's_white', -6, py, -3, 1);
    place('brick_1x4', 's_white', 5, py, -3, 1);
  }
  for (let x = -6; x <= 4; x += 2) {
    place('slope45_2x2', 's_red', x, 10, 0, 0);
    place('slope45_2x2', 's_red', x, 10, -4, 2);
  }
  place('brick_2x6', 's_red', -6, 10, -2, 1);
  place('brick_2x6', 's_red', 0, 10, -2, 1);
  place('tile_2x4', 's_dred', -4, 13, -2, 1);
  place('tile_2x4', 's_dred', 0, 13, -2, 1);
  place('brick_2x2', 's_dgray', 3, 13, -2);
  place('round_plate_1x1', 't_orange', 3, 16, -2);
  place('fence_1x4', 's_white', -6, 1, 3);
  place('fence_1x4', 's_white', 2, 1, 3);
  place('arch_1x4', 's_tan', -2, 1, 3);
  place('cyl_1x1', 's_green', -6, 4, 3);
  place('cone_1x1', 's_green', -6, 7, 3);
  place('dome_2x2', 't_yellow', -1, 4, 3);
  place('wheel_axle_2x4', 's_lgray', -2, 0, 6);
  place('wheel_axle_2x4', 's_lgray', -2, 0, 10);
  place('plate_4x4', 's_blue', -2, 3, 7);
  place('plate_2x4', 's_blue', -2, 3, 5, 1);
  place('wedge_plate_l_2x3', 's_azur', -2, 4, 5);
  place('wedge_plate_r_2x3', 's_azur', 0, 4, 5);
  place('slope_curved_2x2', 's_blue', -1, 4, 8);
  place('snot_1x1', 's_yellow', -1, 4, 10);
  place('snot_1x1', 's_yellow', 0, 4, 10);
  const qBase = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1));
  for (const lx of [-0.5, 0.5]) {
    b.items.push({
      defId: 'round_plate_1x1',
      colorId: 'g_cyan',
      pos: [lx, 4 * PLATE_H + 0.6, 11],
      quat: [qBase.x, qBase.y, qBase.z, qBase.w]
    });
  }
  return { items: b.items, minW: 32, minD: 32 };
}

const PRESET_MODELS = [
  { id: 'gundam_rx78', name: 'Gundam RX-78-2', icon: '🤖', bg: '#1d4ed8', desc: 'Mecha Chibi kinh điển: V-Fin vàng, mắt phát sáng, khiên & beam saber', build: buildGundamRX78 },
  { id: 'zaku_char', name: 'Zaku II Đỏ (Char)', icon: '🛡️', bg: '#b91c1c', desc: 'Chiến cơ Zeon đỏ thẫm, mắt Mono-Eye Neon hồng & vai gai', build: buildZakuRed },
  { id: 'doraemon', name: 'Doraemon', icon: '🐱', bg: '#0284c7', desc: 'Mèo máy tương lai xanh ngọc, chuông vàng & túi thần kỳ', build: buildDoraemon },
  { id: 'pikachu', name: 'Pikachu', icon: '⚡', bg: '#eab308', desc: 'Chuột điện vàng rực, má đỏ, tai đen & đuôi tia sét 3D', build: buildPikachu },
  { id: 'totoro', name: 'Totoro (Ghibli)', icon: '🌿', bg: '#64748b', desc: 'Thần rừng Ghibli xám tròn trịa cùng chiếc lá xanh trên đầu', build: buildTotoro },
  { id: 'tanjiro', name: 'Tanjiro (Kimetsu)', icon: '⚔️', bg: '#15803d', desc: 'Kiếm sĩ áo caro xanh-đen cùng thanh Nichirin ánh bạc', build: buildTanjiro },
  { id: 'cottage_car', name: 'Nhà & Xe Đua LEGO', icon: '🏠', bg: '#ea580c', desc: 'Ngôi nhà mái dốc có cửa sổ, vòm cổng và xe đua gắn đèn SNOT', build: buildCottageCar }
];

function renderPresetsModal() {
  const grid = document.getElementById('preset-grid');
  grid.innerHTML = '';
  for (const p of PRESET_MODELS) {
    const built = p.build();
    const card = document.createElement('div');
    card.className = 'preset-card';
    card.innerHTML = `
      <div class="preset-top">
        <div class="preset-badge" style="background:${p.bg}">${p.icon}</div>
        <div>
          <div style="font-weight:800; font-size:13px;">${p.name}</div>
          <div style="font-size:11px; color:var(--text-muted);">${built.items.length} khối gạch</div>
        </div>
      </div>
      <div style="font-size:11.5px; color:var(--text-muted); line-height:1.4; flex:1;">${p.desc}</div>
      <div class="preset-actions">
        <button class="btn btn-primary" data-preset-act="place" style="justify-content:center;">Lắp sẵn</button>
        <button class="btn btn-outline" data-preset-act="guide" style="justify-content:center;">Khung tự lắp</button>
      </div>
    `;
    card.querySelector('[data-preset-act="place"]').addEventListener('click', () => {
      const res = p.build();
      placeModelImmediate(res.items, res.minW, res.minD);
      closeAllModals();
    });
    card.querySelector('[data-preset-act="guide"]').addEventListener('click', () => {
      const res = p.build();
      clearSceneAll(false);
      startBlueprint(p.name, res.items, res.minW, res.minD);
      closeAllModals();
    });
    grid.appendChild(card);
  }
}

// Image-to-LEGO Importer Logic
const SOLID_RGB_CACHE = COLORS.filter(c => c.group === 'solid').map(c => {
  const hex = c.hex.replace('#', '');
  return {
    id: c.id,
    hex: c.hex,
    r: parseInt(hex.slice(0, 2), 16),
    g: parseInt(hex.slice(2, 4), 16),
    b: parseInt(hex.slice(4, 6), 16)
  };
});

function closestLegoSolidColor(r, g, b) {
  let best = SOLID_RGB_CACHE[0];
  let bestDist = Infinity;
  for (const c of SOLID_RGB_CACHE) {
    const dr = r - c.r;
    const dg = g - c.g;
    const db = b - c.b;
    const d = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
    if (d < bestDist) {
      bestDist = d;
      best = c;
    }
  }
  return best;
}

let loadedSourceImage = null;
let generatedImageModel = null;

function rebuildImagePreviewAndModel() {
  if (!loadedSourceImage) return;
  const targetW = Math.max(8, Math.min(48, Number(document.getElementById('img-width-range').value) || 24));
  const orientMode = document.getElementById('img-orient-mode').value;
  const mergeRuns = document.getElementById('img-merge-runs').checked;
  const removeBg = document.getElementById('img-remove-bg').checked;
  document.getElementById('img-width-val').textContent = String(targetW);

  const aspect = loadedSourceImage.height / Math.max(1, loadedSourceImage.width);
  const targetH = Math.max(4, Math.min(48, Math.round(targetW * aspect)));

  const off = document.createElement('canvas');
  off.width = targetW;
  off.height = targetH;
  const octx = off.getContext('2d', { willReadFrequently: true });
  octx.clearRect(0, 0, targetW, targetH);
  octx.drawImage(loadedSourceImage, 0, 0, targetW, targetH);
  const imgData = octx.getImageData(0, 0, targetW, targetH).data;

  const grid = [];
  for (let y = 0; y < targetH; y++) {
    const row = [];
    for (let x = 0; x < targetW; x++) {
      const i = (y * targetW + x) * 4;
      const r = imgData[i], g = imgData[i + 1], b = imgData[i + 2], a = imgData[i + 3];
      const isNearWhite = removeBg && r > 240 && g > 240 && b > 240;
      if (a < 120 || isNearWhite) {
        row.push(null);
      } else {
        row.push(closestLegoSolidColor(r, g, b));
      }
    }
    grid.push(row);
  }

  // Draw crisp LEGO preview onto #img-lego-preview
  const prevCanvas = document.getElementById('img-lego-preview');
  const cellPx = Math.max(4, Math.floor(180 / Math.max(targetW, targetH)));
  prevCanvas.width = targetW * cellPx;
  prevCanvas.height = targetH * cellPx;
  const pctx = prevCanvas.getContext('2d');
  pctx.clearRect(0, 0, prevCanvas.width, prevCanvas.height);
  for (let y = 0; y < targetH; y++) {
    for (let x = 0; x < targetW; x++) {
      const c = grid[y][x];
      if (!c) continue;
      pctx.fillStyle = c.hex;
      pctx.fillRect(x * cellPx, y * cellPx, cellPx, cellPx);
      if (cellPx >= 6) {
        pctx.strokeStyle = 'rgba(15,23,42,0.18)';
        pctx.strokeRect(x * cellPx + 0.5, y * cellPx + 0.5, cellPx - 1, cellPx - 1);
      }
    }
  }

  // Convert pixel grid into brick items
  const builder = makeModelBuilder();
  const startX = -Math.floor(targetW / 2);
  const startZ = orientMode === 'flat' ? -Math.floor(targetH / 2) : 0;

  for (let py = 0; py < targetH; py++) {
    let px = 0;
    while (px < targetW) {
      const cell = grid[py][px];
      if (!cell) { px++; continue; }
      let run = 1;
      if (mergeRuns) {
        while (px + run < targetW && grid[py][px + run] && grid[py][px + run].id === cell.id && run < 4) {
          run++;
        }
      }
      if (orientMode === 'standing') {
        const defId = run === 4 ? 'brick_1x4' : run === 3 ? 'brick_1x3' : run === 2 ? 'brick_1x2' : 'brick_1x1';
        const yPlate = (targetH - 1 - py) * 3;
        builder.add(defId, cell.id, startX + px, yPlate, startZ, 1);
      } else {
        const defId = run === 4 ? 'plate_1x4' : run === 3 ? 'plate_1x2' : run === 2 ? 'plate_1x2' : 'plate_1x1';
        const actualRun = run === 3 ? 2 : run;
        builder.add(defId, cell.id, startX + px, 0, startZ + py, 1);
        run = actualRun;
      }
      px += run;
    }
  }

  generatedImageModel = {
    items: builder.items,
    minW: Math.max(16, targetW + 4),
    minD: orientMode === 'flat' ? Math.max(16, targetH + 4) : 16
  };
  document.getElementById('img-brick-est').textContent = String(builder.items.length);
  document.getElementById('img-btn-blueprint').disabled = builder.items.length === 0;
  document.getElementById('img-btn-build-now').disabled = builder.items.length === 0;
}

function handleImageFile(file) {
  if (!file || !file.type.startsWith('image/')) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      loadedSourceImage = img;
      const origImg = document.getElementById('img-orig-preview');
      origImg.src = reader.result;
      origImg.style.display = 'block';
      document.getElementById('img-orig-empty').style.display = 'none';
      rebuildImagePreviewAndModel();
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

function openModal(id) {
  if (id === 'presets-modal') renderPresetsModal();
  if (id === 'device-saves-modal') renderDeviceSavesList();
  document.getElementById(id).classList.add('open');
}
function closeAllModals() {
  document.querySelectorAll('.modal-backdrop').forEach(m => m.classList.remove('open'));
}

function loadStarterDemo() {
  const res = buildCottageCar();
  placeModelImmediate(res.items, res.minW, res.minD);
}

// =========================================================================
// 13. CAMERA PRESETS & TOASTS
// =========================================================================
function setCameraPreset(preset) {
  const dist = Math.max(18, Math.max(baseplateW, baseplateD) * 0.92);
  controls.target.set(0, 1.5, 0);
  if (preset === 'iso') {
    camera.position.set(dist * 0.72, dist * 0.65, dist * 0.82);
  } else if (preset === 'top') {
    camera.position.set(0, dist * 1.15, 0.01);
  } else if (preset === 'front') {
    camera.position.set(0, dist * 0.35, dist);
  } else if (preset === 'side') {
    camera.position.set(dist, dist * 0.35, 0);
  }
  controls.update();
}

function showToast() {
  // Unnecessary popups intentionally disabled
}

// =========================================================================
// 14. UI RENDERING & BINDINGS
// =========================================================================
let activeCategory = 'all';
let searchQuery = '';

function renderCategoryPills() {
  const wrap = document.getElementById('cat-pills');
  wrap.innerHTML = '';
  for (const cat of CATEGORIES) {
    const btn = document.createElement('button');
    btn.className = `cat-pill ${activeCategory === cat.id ? 'active' : ''}`;
    btn.textContent = cat.label;
    btn.addEventListener('click', () => {
      activeCategory = cat.id;
      renderCategoryPills();
      renderBrickCatalog();
      if (cat.id === 'custom') {
        document.getElementById('custom-gen-body').classList.remove('hidden');
        document.getElementById('custom-gen-chevron').textContent = '▾';
      }
    });
    wrap.appendChild(btn);
  }
}

function renderBrickCatalog() {
  const container = document.getElementById('brick-scroll');
  container.innerHTML = '';
  const q = searchQuery.trim().toLowerCase();

  const filtered = BRICK_DEFS.filter(def => {
    if (activeCategory !== 'all' && def.category !== activeCategory) return false;
    if (q && !def.name.toLowerCase().includes(q) && !def.id.toLowerCase().includes(q)) return false;
    return true;
  });

  document.getElementById('brick-lib-count').textContent = `${filtered.length} loại`;

  if (filtered.length === 0) {
    container.innerHTML = `<div style="text-align:center; padding:24px 10px; color:var(--text-muted); font-size:12px;">
      Không tìm thấy gạch phù hợp.<br/>Hãy thử từ khóa khác hoặc dùng trình tạo tùy chỉnh bên dưới.
    </div>`;
    return;
  }

  const catsToShow = activeCategory === 'all'
    ? CATEGORIES.filter(c => c.id !== 'all')
    : CATEGORIES.filter(c => c.id === activeCategory);

  for (const cat of catsToShow) {
    const list = filtered.filter(d => d.category === cat.id);
    if (list.length === 0) continue;

    const section = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'cat-section-title';
    title.innerHTML = `<span>${cat.label}</span><span>${list.length}</span>`;
    section.appendChild(title);

    const grid = document.createElement('div');
    grid.className = 'brick-grid';

    for (const def of list) {
      const card = document.createElement('button');
      card.className = `brick-card ${selectedDefId === def.id ? 'selected' : ''}`;
      card.dataset.defId = def.id;
      card.title = `${def.name} (${def.w}×${def.d}, cao ${def.hPlates} plate)`;
      card.innerHTML = `
        <div class="brick-svg-wrap">${generateBrickSVG(def)}</div>
        <div class="brick-name">${def.name}</div>
        <div class="brick-dim">${def.w}×${def.d} · ${def.hPlates}p</div>
      `;
      card.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'touch' && e.button !== 0) return;
        startPaletteCardDrag(e, def);
      });
      card.addEventListener('click', () => {
        if (performance.now() < suppressCardClickUntil) return;
        selectBrickDef(def.id);
        if (currentMode !== 'build') setMode('build');
      });
      grid.appendChild(card);
    }

    section.appendChild(grid);
    container.appendChild(section);
  }
}

function selectBrickDef(defId) {
  selectedDefId = defId;
  const def = BRICK_MAP.get(defId);
  if (def) {
    document.getElementById('hud-brick-label').textContent = def.name;
    document.getElementById('dock-brick-name').textContent = def.name;
    syncGhostGeometry();
  }
  document.querySelectorAll('.brick-card').forEach(el => {
    el.classList.toggle('selected', el.dataset.defId === defId);
  });
  updateGhostAndHover();
}

function renderColorPalette() {
  const container = document.getElementById('color-scroll');
  container.innerHTML = '';
  for (const grp of COLOR_GROUPS) {
    const items = COLORS.filter(c => c.group === grp.id);
    const sec = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'color-group-title';
    title.innerHTML = `<span>${grp.label}</span><span>${items.length}</span>`;
    sec.appendChild(title);

    const grid = document.createElement('div');
    grid.className = 'swatch-grid';
    for (const c of items) {
      const sw = document.createElement('button');
      sw.className = `swatch mat-${c.group} ${selectedColorId === c.id ? 'selected' : ''}`;
      sw.style.backgroundColor = c.hex;
      sw.style.color = c.hex;
      sw.dataset.colorId = c.id;
      sw.title = `${c.name} (${grp.label})`;
      sw.addEventListener('click', () => selectColor(c.id));
      grid.appendChild(sw);
    }
    sec.appendChild(grid);
    container.appendChild(sec);
  }
}

function selectColor(colorId) {
  selectedColorId = colorId;
  const spec = COLOR_MAP.get(colorId);
  if (spec) {
    const grp = COLOR_GROUPS.find(g => g.id === spec.group);
    document.getElementById('active-swatch').style.background = spec.hex;
    document.getElementById('active-color-name').textContent = spec.name;
    document.getElementById('active-color-mat').textContent = grp ? grp.label : '';
    document.getElementById('dock-color-dot').style.background = spec.hex;
    document.getElementById('dock-color-name').textContent = spec.name;
  }
  document.querySelectorAll('.swatch').forEach(el => {
    el.classList.toggle('selected', el.dataset.colorId === colorId);
  });
}

function setMode(mode) {
  currentMode = mode;
  viewportEl.className = `mode-${mode}`;
  document.querySelectorAll('[data-mode]').forEach(btn => {
    const m = btn.dataset.mode;
    btn.classList.remove('active', 'erase-active', 'paint-active', 'pick-active');
    if (m === mode) {
      btn.classList.add('active');
      if (m === 'erase') btn.classList.add('erase-active');
      if (m === 'paint') btn.classList.add('paint-active');
      if (m === 'eyedropper') btn.classList.add('pick-active');
    }
  });
  updateGhostAndHover();
}

// Wire UI Events
document.querySelectorAll('[data-mode]').forEach(btn => {
  btn.addEventListener('click', () => setMode(btn.dataset.mode));
});

document.querySelectorAll('[data-cam]').forEach(btn => {
  btn.addEventListener('click', () => {
    setCameraPreset(btn.dataset.cam);
    if (btn.closest('#mobile-menu-sheet')) setMobileSheet(null);
  });
});

document.getElementById('btn-undo').addEventListener('click', performUndo);
document.getElementById('btn-redo').addEventListener('click', performRedo);

document.getElementById('baseplate-size').addEventListener('change', (e) => {
  const val = e.target.value;
  const customGrp = document.getElementById('bp-custom-group');
  if (val === 'custom') {
    customGrp.classList.add('visible');
    document.getElementById('bp-w-input').focus();
    return;
  }
  const [w, d] = val.split('x').map(Number);
  applyBaseplateSize(w, d);
});

const applyDeskCustomBP = () => {
  applyBaseplateSize(
    document.getElementById('bp-w-input').value,
    document.getElementById('bp-d-input').value
  );
};
document.getElementById('bp-apply-btn').addEventListener('click', applyDeskCustomBP);
['bp-w-input', 'bp-d-input'].forEach(id => {
  document.getElementById(id).addEventListener('keydown', (e) => {
    if (e.key === 'Enter') applyDeskCustomBP();
  });
});

document.getElementById('baseplate-color').addEventListener('change', (e) => {
  baseplateColor = e.target.value;
  baseplateMat.color.set(baseplateColor);
});

document.getElementById('btn-grid').addEventListener('click', () => {
  showGrid = !showGrid;
  if (baseplateGrid) baseplateGrid.visible = showGrid;
  document.getElementById('btn-grid').classList.toggle('active', showGrid);
});

document.getElementById('btn-demo').addEventListener('click', () => openModal('presets-modal'));
document.getElementById('btn-import-img').addEventListener('click', () => openModal('img-modal'));
document.getElementById('btn-device-saves').addEventListener('click', () => openModal('device-saves-modal'));
document.getElementById('presets-close').addEventListener('click', closeAllModals);
document.getElementById('img-modal-close').addEventListener('click', closeAllModals);
document.getElementById('device-saves-close').addEventListener('click', closeAllModals);
document.getElementById('device-save-now').addEventListener('click', () => {
  const inp = document.getElementById('device-save-name');
  saveToDeviceSlot(inp.value);
  inp.value = '';
});
document.querySelectorAll('.modal-backdrop').forEach(bd => {
  bd.addEventListener('click', (e) => { if (e.target === bd) closeAllModals(); });
});

// Blueprint HUD controls
document.getElementById('bp-auto-match').addEventListener('click', (e) => {
  autoMatchBlueprint = !autoMatchBlueprint;
  e.currentTarget.classList.toggle('active', autoMatchBlueprint);
  updateGhostAndHover();
});
document.getElementById('bp-toggle-vis').addEventListener('click', (e) => {
  blueprintVisible = !blueprintVisible;
  e.currentTarget.textContent = blueprintVisible ? '👁️ Hiện' : '🙈 Đã ẩn';
  e.currentTarget.classList.toggle('active', blueprintVisible);
  syncBlueprintMatches();
  updateGhostAndHover();
});
document.getElementById('bp-fill-rest').addEventListener('click', fillRemainingBlueprint);
document.getElementById('bp-close-btn').addEventListener('click', () => {
  clearBlueprint();
  updateGhostAndHover();
});

// Image-to-LEGO Importer wiring
const imgDropzone = document.getElementById('img-dropzone');
const imgFileInput = document.getElementById('img-file-input');
imgDropzone.addEventListener('click', () => imgFileInput.click());
imgDropzone.addEventListener('dragover', (e) => { e.preventDefault(); imgDropzone.style.background = '#dbeafe'; });
imgDropzone.addEventListener('dragleave', () => { imgDropzone.style.background = '#eff6ff'; });
imgDropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  imgDropzone.style.background = '#eff6ff';
  if (e.dataTransfer.files && e.dataTransfer.files[0]) handleImageFile(e.dataTransfer.files[0]);
});
imgFileInput.addEventListener('change', (e) => {
  if (e.target.files[0]) handleImageFile(e.target.files[0]);
  e.target.value = '';
});
['img-width-range', 'img-orient-mode', 'img-merge-runs', 'img-remove-bg'].forEach(id => {
  document.getElementById(id).addEventListener('input', rebuildImagePreviewAndModel);
  document.getElementById(id).addEventListener('change', rebuildImagePreviewAndModel);
});
document.getElementById('img-btn-blueprint').addEventListener('click', () => {
  if (!generatedImageModel) return;
  clearSceneAll(false);
  startBlueprint('Mẫu từ ảnh', generatedImageModel.items, generatedImageModel.minW, generatedImageModel.minD);
  closeAllModals();
});
document.getElementById('img-btn-build-now').addEventListener('click', () => {
  if (!generatedImageModel) return;
  placeModelImmediate(generatedImageModel.items, generatedImageModel.minW, generatedImageModel.minD);
  closeAllModals();
});

document.getElementById('btn-save-json').addEventListener('click', saveJSON);
document.getElementById('btn-load-json').addEventListener('click', () => {
  document.getElementById('file-json-input').click();
});
document.getElementById('file-json-input').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      loadJSONObject(JSON.parse(reader.result));
    } catch {
      setStatusBadge('Không thể đọc file JSON', 'invalid');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
});
document.getElementById('btn-screenshot').addEventListener('click', takeScreenshot);
document.getElementById('btn-export-glb').addEventListener('click', exportGLB);
document.getElementById('btn-clear').addEventListener('click', () => {
  if (placedBricks.size === 0) return;
  clearSceneAll(true);
});

// Search
const searchInput = document.getElementById('brick-search');
const searchClear = document.getElementById('brick-search-clear');
searchInput.addEventListener('input', () => {
  searchQuery = searchInput.value;
  searchClear.style.display = searchQuery ? 'block' : 'none';
  renderBrickCatalog();
});
searchClear.addEventListener('click', () => {
  searchInput.value = '';
  searchQuery = '';
  searchClear.style.display = 'none';
  renderBrickCatalog();
});

// Custom brick generator UI (start collapsed on mobile for spacious brick browsing)
if (window.innerWidth <= 768) {
  document.getElementById('custom-gen-body').classList.add('hidden');
  document.getElementById('custom-gen-chevron').textContent = '▸';
}
document.getElementById('custom-gen-toggle').addEventListener('click', () => {
  const body = document.getElementById('custom-gen-body');
  const chev = document.getElementById('custom-gen-chevron');
  const hidden = body.classList.toggle('hidden');
  chev.textContent = hidden ? '▸' : '▾';
});
document.getElementById('custom-kind').addEventListener('change', (e) => {
  const hEl = document.getElementById('custom-h');
  if (e.target.value === 'plate' || e.target.value === 'tile') hEl.value = 1;
  else if (e.target.value === 'brick' || e.target.value === 'slope') hEl.value = 3;
});
document.getElementById('btn-create-custom').addEventListener('click', () => {
  const w = Number(document.getElementById('custom-w').value) || 2;
  const d = Number(document.getElementById('custom-d').value) || 2;
  const h = Number(document.getElementById('custom-h').value) || 3;
  const kind = document.getElementById('custom-kind').value;
  createCustomBrick(w, d, h, kind);
  if (currentMode !== 'build') setMode('build');
});

// Panel collapse toggles
const leftPanel = document.getElementById('left-panel');
const toggleLeftBtn = document.getElementById('toggle-left');
toggleLeftBtn.addEventListener('click', () => {
  const col = leftPanel.classList.toggle('collapsed');
  toggleLeftBtn.classList.toggle('collapsed', col);
  toggleLeftBtn.textContent = col ? '›' : '‹';
});

const rightPanel = document.getElementById('right-panel');
const toggleRightBtn = document.getElementById('toggle-right');
toggleRightBtn.addEventListener('click', () => {
  const col = rightPanel.classList.toggle('collapsed');
  toggleRightBtn.classList.toggle('collapsed', col);
  toggleRightBtn.textContent = col ? '‹' : '›';
});

// Dynamic topbar offset tracking for wrapped tablet layouts
const topbarEl = document.getElementById('topbar');
if (window.ResizeObserver) {
  new ResizeObserver(() => {
    const h = topbarEl.getBoundingClientRect().height;
    document.documentElement.style.setProperty('--topbar-offset', `${Math.round(h + 18)}px`);
  }).observe(topbarEl);
}

// Mobile Bottom Sheet Management & Wiring
const mobileMenuSheet = document.getElementById('mobile-menu-sheet');
let activeMobileSheet = null; // 'left' | 'right' | 'menu' | null

function setMobileSheet(name) {
  activeMobileSheet = activeMobileSheet === name ? null : name;
  leftPanel.classList.toggle('mobile-open', activeMobileSheet === 'left');
  rightPanel.classList.toggle('mobile-open', activeMobileSheet === 'right');
  mobileMenuSheet.classList.toggle('mobile-open', activeMobileSheet === 'menu');
  document.querySelectorAll('.dock-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.sheet === activeMobileSheet);
  });
}

document.querySelectorAll('.dock-tab').forEach(btn => {
  btn.addEventListener('click', () => setMobileSheet(btn.dataset.sheet));
});
document.querySelectorAll('[data-close-sheet]').forEach(btn => {
  btn.addEventListener('click', () => setMobileSheet(null));
});

document.getElementById('mob-undo').addEventListener('click', performUndo);
document.getElementById('mob-redo').addEventListener('click', performRedo);
document.getElementById('mob-presets').addEventListener('click', () => openModal('presets-modal'));
document.getElementById('mob-import-img').addEventListener('click', () => openModal('img-modal'));
document.getElementById('mob-rot-btn').addEventListener('click', () => {
  rotY = (rotY + 1) % 4;
  updateOrientationHUD();
  updateGhostAndHover();
});
document.getElementById('mob-tilt-btn').addEventListener('click', () => {
  tilt = (tilt + 1) % 3;
  updateOrientationHUD();
  updateGhostAndHover();
});

let mobileBrushMode = false;
const mobBrushBtn = document.getElementById('mob-brush-toggle');
mobBrushBtn.addEventListener('click', () => {
  mobileBrushMode = !mobileBrushMode;
  controls.enableRotate = !mobileBrushMode;
  mobBrushBtn.classList.toggle('brush-on', mobileBrushMode);
  mobBrushBtn.textContent = mobileBrushMode ? '✏️ Kéo đặt' : '✋ Xoay';
});

document.querySelectorAll('.mob-bp-preset').forEach(btn => {
  btn.addEventListener('click', () => {
    const [w, d] = btn.dataset.bp.split('x').map(Number);
    applyBaseplateSize(w, d);
  });
});
document.getElementById('mob-bp-apply').addEventListener('click', () => {
  applyBaseplateSize(
    document.getElementById('mob-bp-w').value,
    document.getElementById('mob-bp-d').value
  );
});

const mobColorSel = document.getElementById('mob-baseplate-color');
const deskColorSel = document.getElementById('baseplate-color');
mobColorSel.addEventListener('change', () => {
  deskColorSel.value = mobColorSel.value;
  deskColorSel.dispatchEvent(new Event('change'));
});
deskColorSel.addEventListener('change', () => { mobColorSel.value = deskColorSel.value; });

const mobGridBtn = document.getElementById('mob-btn-grid');
mobGridBtn.addEventListener('click', () => {
  document.getElementById('btn-grid').click();
  mobGridBtn.classList.toggle('active', showGrid);
  mobGridBtn.textContent = showGrid ? 'Lưới: Đang bật' : 'Lưới: Đang tắt';
});
document.getElementById('mob-btn-demo').addEventListener('click', () => { setMobileSheet(null); openModal('presets-modal'); });
document.getElementById('mob-btn-img').addEventListener('click', () => { setMobileSheet(null); openModal('img-modal'); });
document.getElementById('mob-btn-device-saves').addEventListener('click', () => { setMobileSheet(null); openModal('device-saves-modal'); });
document.getElementById('mob-btn-load').addEventListener('click', () => { document.getElementById('btn-load-json').click(); setMobileSheet(null); });
document.getElementById('mob-btn-save').addEventListener('click', saveJSON);
document.getElementById('mob-btn-shot').addEventListener('click', () => { setMobileSheet(null); setTimeout(takeScreenshot, 240); });
document.getElementById('mob-btn-glb').addEventListener('click', exportGLB);
document.getElementById('mob-btn-clear').addEventListener('click', () => { document.getElementById('btn-clear').click(); setMobileSheet(null); });

// =========================================================================
// 15. PALETTE DRAG-TO-PLACE & CANVAS RAPID STROKE / TOUCH INPUTS
// =========================================================================
const canvas = renderer.domElement;
const dragPillEl = document.getElementById('drag-pill');
const activeTouches = new Map();
let touchTapCandidate = null;
let paletteDrag = null;
let suppressCardClickUntil = 0;
let canvasStroke = null;
const _strokePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _strokeIntersect = new THREE.Vector3();

function isPointOverCanvasOnly(clientX, clientY) {
  const el = document.elementFromPoint(clientX, clientY);
  return el === canvas;
}

function activatePaletteDrag() {
  if (!paletteDrag || paletteDrag.active) return;
  paletteDrag.active = true;
  if (paletteDrag.pointerType === 'touch') {
    leftPanel.classList.add('drag-hiding');
  }
  selectBrickDef(paletteDrag.def.id);
  if (currentMode !== 'build') setMode('build');
  dragPillEl.textContent = `🧱 ${paletteDrag.def.name} — Thả để đặt`;
  dragPillEl.style.display = 'block';
}

function startPaletteCardDrag(e, def) {
  paletteDrag = {
    def,
    pointerId: e.pointerId,
    pointerType: e.pointerType,
    startX: e.clientX,
    startY: e.clientY,
    active: false,
    timer: null
  };
  if (e.pointerType === 'touch') {
    paletteDrag.timer = setTimeout(() => {
      if (paletteDrag && !paletteDrag.active) {
        activatePaletteDrag();
        const targetY = Math.max(56, paletteDrag.startY - 38);
        dragPillEl.style.left = `${paletteDrag.startX}px`;
        dragPillEl.style.top = `${targetY}px`;
      }
    }, 220);
  }
}

window.addEventListener('pointermove', (e) => {
  if (!paletteDrag || e.pointerId !== paletteDrag.pointerId) return;
  const dist = Math.hypot(e.clientX - paletteDrag.startX, e.clientY - paletteDrag.startY);
  const isTouch = paletteDrag.pointerType === 'touch';

  if (!paletteDrag.active) {
    if (isTouch) {
      const panelRect = leftPanel.getBoundingClientRect();
      if (e.clientY < panelRect.top - 6) {
        if (paletteDrag.timer) clearTimeout(paletteDrag.timer);
        activatePaletteDrag();
      } else if (dist > 8) {
        // User is scrolling the brick list inside the sheet
        if (paletteDrag.timer) clearTimeout(paletteDrag.timer);
        paletteDrag = null;
        return;
      }
    } else if (dist > 8) {
      activatePaletteDrag();
    }
  }

  if (paletteDrag && paletteDrag.active) {
    const targetY = isTouch ? Math.max(56, e.clientY - 38) : e.clientY;
    dragPillEl.style.left = `${e.clientX}px`;
    dragPillEl.style.top = `${targetY}px`;
    const rect = canvas.getBoundingClientRect();
    pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((targetY - rect.top) / rect.height) * 2 + 1;
    isPointerOverCanvas = isTouch ? (e.clientY < leftPanel.getBoundingClientRect().top) : isPointOverCanvasOnly(e.clientX, e.clientY);
    updateGhostAndHover();
  }
});

function finishPaletteDrag(e, commit) {
  if (!paletteDrag || e.pointerId !== paletteDrag.pointerId) return;
  if (paletteDrag.timer) clearTimeout(paletteDrag.timer);
  const wasActive = paletteDrag.active;
  const isTouch = paletteDrag.pointerType === 'touch';
  if (wasActive) {
    suppressCardClickUntil = performance.now() + 180;
    dragPillEl.style.display = 'none';
    leftPanel.classList.remove('drag-hiding');
    if (commit) {
      const targetY = isTouch ? Math.max(56, e.clientY - 38) : e.clientY;
      const canDrop = isTouch
        ? e.clientY < leftPanel.getBoundingClientRect().top
        : isPointOverCanvasOnly(e.clientX, e.clientY);
      if (canDrop) {
        const rect = canvas.getBoundingClientRect();
        pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNDC.y = -((targetY - rect.top) / rect.height) * 2 + 1;
        isPointerOverCanvas = true;
        updateGhostAndHover();
        handlePlaceBrick();
      }
    }
    if (isTouch) {
      isPointerOverCanvas = false;
      ghostMesh.visible = false;
    }
  }
  paletteDrag = null;
}

window.addEventListener('pointerup', (e) => finishPaletteDrag(e, true));
window.addEventListener('pointercancel', (e) => finishPaletteDrag(e, false));

function updateStrokePlacementAt(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  isPointerOverCanvas = true;

  if (!canvasStroke) {
    updateGhostAndHover();
    return;
  }

  if (canvasStroke.mode === 'build') {
    if (canvasStroke.blueprintMode) {
      updateGhostAndHover();
      if (currentHoverBlueprint && currentCandidate && currentCandidate.valid) {
        const snapshot = {
          id: nextBrickId++,
          defId: currentCandidate.def.id,
          colorId: currentCandidate.colorId || selectedColorId,
          pos: [currentCandidate.pos.x, currentCandidate.pos.y, currentCandidate.pos.z],
          quat: [currentCandidate.quat.x, currentCandidate.quat.y, currentCandidate.quat.z, currentCandidate.quat.w]
        };
        addBrickInternal(snapshot);
        canvasStroke.placedSnaps.push(snapshot);
      }
      return;
    }
    raycaster.setFromCamera(pointerNDC, camera);
    _strokePlane.constant = -canvasStroke.planeY;
    if (!raycaster.ray.intersectPlane(_strokePlane, _strokeIntersect)) return;

    const { def, quat, bounds, spanX, spanZ } = canvasStroke;
    const halfW = baseplateW * 0.5;
    const halfD = baseplateD * 0.5;
    const stepX = Math.abs(spanX - Math.round(spanX)) < 0.05 ? 1.0 : 0.5;
    const stepZ = Math.abs(spanZ - Math.round(spanZ)) < 0.05 ? 1.0 : 0.5;
    const minX = stepX === 1.0
      ? (-halfW + Math.round((_strokeIntersect.x - spanX * 0.5) + halfW))
      : (-halfW + Math.round(((_strokeIntersect.x - spanX * 0.5) + halfW) * 2) / 2);
    const minZ = stepZ === 1.0
      ? (-halfD + Math.round((_strokeIntersect.z - spanZ * 0.5) + halfD))
      : (-halfD + Math.round(((_strokeIntersect.z - spanZ * 0.5) + halfD) * 2) / 2);

    const clampedMinX = Math.max(-halfW, Math.min(halfW - spanX, minX));
    const clampedMinZ = Math.max(-halfD, Math.min(halfD - spanZ, minZ));
    const pos = new THREE.Vector3(
      clampedMinX - bounds.min.x,
      canvasStroke.planeY - bounds.min.y,
      clampedMinZ - bounds.min.z
    );
    const aabbs = computeWorldAABBs(def, pos, quat);
    const status = checkPlacementValid(aabbs);

    ghostMesh.position.copy(pos);
    ghostMesh.quaternion.copy(quat);
    ghostMesh.material = status.valid ? ghostValidMat : ghostInvalidMat;
    ghostEdges.material = status.valid ? ghostEdgeValidMat : ghostEdgeInvalidMat;
    ghostMesh.visible = true;
    setStatusBadge(status.reason, status.valid ? 'valid' : 'invalid');

    if (status.valid) {
      const snapshot = {
        id: nextBrickId++,
        defId: def.id,
        colorId: selectedColorId,
        pos: [pos.x, pos.y, pos.z],
        quat: [quat.x, quat.y, quat.z, quat.w]
      };
      addBrickInternal(snapshot);
      canvasStroke.placedSnaps.push(snapshot);
    }
  } else if (canvasStroke.mode === 'paint') {
    updateGhostAndHover();
    if (currentHoverBrick && currentHoverBrick.colorId !== selectedColorId) {
      const oldColorId = currentHoverBrick.colorId;
      paintBrickInternal(currentHoverBrick.id, selectedColorId);
      canvasStroke.paintChanges.push({ id: currentHoverBrick.id, oldColorId, newColorId: selectedColorId });
    }
  } else if (canvasStroke.mode === 'erase') {
    updateGhostAndHover();
    if (currentHoverBrick) {
      const snap = removeBrickInternal(currentHoverBrick.id);
      if (snap) canvasStroke.removedSnaps.push(snap);
      updateGhostAndHover();
    }
  }
}

function beginCanvasStroke(pointerId, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  isPointerOverCanvas = true;
  updateGhostAndHover();

  if (currentMode === 'eyedropper') {
    handleEyedropper(currentHoverBrick);
    return;
  }

  if (currentMode === 'build') {
    if (blueprintVisible && blueprintItems.length > 0 && currentHoverBlueprint) {
      canvasStroke = {
        pointerId,
        mode: 'build',
        blueprintMode: true,
        placedSnaps: []
      };
      if (currentCandidate && currentCandidate.valid) {
        const snapshot = {
          id: nextBrickId++,
          defId: currentCandidate.def.id,
          colorId: currentCandidate.colorId || selectedColorId,
          pos: [currentCandidate.pos.x, currentCandidate.pos.y, currentCandidate.pos.z],
          quat: [currentCandidate.quat.x, currentCandidate.quat.y, currentCandidate.quat.z, currentCandidate.quat.w]
        };
        addBrickInternal(snapshot);
        canvasStroke.placedSnaps.push(snapshot);
      }
      return;
    }
    const def = BRICK_MAP.get(selectedDefId);
    if (!def) return;
    const quat = currentCandidate ? currentCandidate.quat.clone() : getOrientationQuat(rotY, tilt);
    const bounds = getTransformedLocalBounds(def, quat);
    const planeY = currentCandidate ? Math.max(0, currentCandidate.pos.y + bounds.min.y) : 0;
    canvasStroke = {
      pointerId,
      mode: 'build',
      def,
      quat,
      bounds,
      spanX: bounds.max.x - bounds.min.x,
      spanZ: bounds.max.z - bounds.min.z,
      planeY,
      placedSnaps: []
    };
    if (currentCandidate && currentCandidate.valid) {
      const snapshot = {
        id: nextBrickId++,
        defId: currentCandidate.def.id,
        colorId: currentCandidate.colorId || selectedColorId,
        pos: [currentCandidate.pos.x, currentCandidate.pos.y, currentCandidate.pos.z],
        quat: [currentCandidate.quat.x, currentCandidate.quat.y, currentCandidate.quat.z, currentCandidate.quat.w]
      };
      addBrickInternal(snapshot);
      canvasStroke.placedSnaps.push(snapshot);
    } else if (currentCandidate && !currentCandidate.valid) {
      setStatusBadge(currentCandidate.reason, 'invalid');
    }
  } else if (currentMode === 'paint') {
    canvasStroke = { pointerId, mode: 'paint', paintChanges: [] };
    if (currentHoverBrick && currentHoverBrick.colorId !== selectedColorId) {
      const oldColorId = currentHoverBrick.colorId;
      paintBrickInternal(currentHoverBrick.id, selectedColorId);
      canvasStroke.paintChanges.push({ id: currentHoverBrick.id, oldColorId, newColorId: selectedColorId });
    }
  } else if (currentMode === 'erase') {
    canvasStroke = { pointerId, mode: 'erase', removedSnaps: [] };
    if (currentHoverBrick) {
      const snap = removeBrickInternal(currentHoverBrick.id);
      if (snap) canvasStroke.removedSnaps.push(snap);
      updateGhostAndHover();
    }
  }
}

function endCanvasStroke() {
  if (!canvasStroke) return;
  if (canvasStroke.mode === 'build') {
    if (canvasStroke.placedSnaps.length === 1) {
      pushAction({ type: 'add', brick: canvasStroke.placedSnaps[0] });
    } else if (canvasStroke.placedSnaps.length > 1) {
      pushAction({ type: 'batchAdd', bricks: canvasStroke.placedSnaps });
    }
  } else if (canvasStroke.mode === 'paint') {
    if (canvasStroke.paintChanges.length === 1) {
      const c = canvasStroke.paintChanges[0];
      pushAction({ type: 'paint', id: c.id, oldColorId: c.oldColorId, newColorId: c.newColorId });
    } else if (canvasStroke.paintChanges.length > 1) {
      pushAction({ type: 'batchPaint', changes: canvasStroke.paintChanges });
    }
  } else if (canvasStroke.mode === 'erase') {
    if (canvasStroke.removedSnaps.length === 1) {
      pushAction({ type: 'remove', brick: canvasStroke.removedSnaps[0] });
    } else if (canvasStroke.removedSnaps.length > 1) {
      pushAction({ type: 'batchRemove', bricks: canvasStroke.removedSnaps });
    }
  }
  canvasStroke = null;
  updateGhostAndHover();
}

canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') {
    if (mobileBrushMode && canvasStroke && canvasStroke.pointerId === e.pointerId && activeTouches.size === 1) {
      updateStrokePlacementAt(e.clientX, e.clientY);
      return;
    }
    if (touchTapCandidate && touchTapCandidate.id === e.pointerId) {
      const dist = Math.hypot(e.clientX - touchTapCandidate.x, e.clientY - touchTapCandidate.y);
      if (dist > 10) touchTapCandidate = null;
    }
    return;
  }
  if (canvasStroke && canvasStroke.pointerId === e.pointerId && (e.buttons & 1)) {
    updateStrokePlacementAt(e.clientX, e.clientY);
    return;
  }
  const rect = canvas.getBoundingClientRect();
  pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  isPointerOverCanvas = true;
  updateGhostAndHover();
});

canvas.addEventListener('pointerleave', (e) => {
  if (e.pointerType === 'touch') return;
  if (!canvasStroke) {
    isPointerOverCanvas = false;
    updateGhostAndHover();
  }
});

function executeToolAtClientPos(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  isPointerOverCanvas = true;
  updateGhostAndHover();

  if (currentMode === 'build') {
    handlePlaceBrick();
  } else if (currentMode === 'erase') {
    handleEraseBrick(currentHoverBrick);
  } else if (currentMode === 'paint') {
    handlePaintBrick(currentHoverBrick);
  } else if (currentMode === 'eyedropper') {
    handleEyedropper(currentHoverBrick);
  }
}

canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') {
    activeTouches.set(e.pointerId, true);
    if (activeTouches.size === 1) {
      if (activeMobileSheet) {
        touchTapCandidate = { id: e.pointerId, x: e.clientX, y: e.clientY, time: performance.now() };
        return;
      }
      if (mobileBrushMode) {
        beginCanvasStroke(e.pointerId, e.clientX, e.clientY);
        touchTapCandidate = null;
      } else {
        touchTapCandidate = { id: e.pointerId, x: e.clientX, y: e.clientY, time: performance.now() };
      }
    } else {
      touchTapCandidate = null;
      if (canvasStroke) endCanvasStroke();
    }
    return;
  }
  if (e.button !== 0) return; // Mouse left click only
  beginCanvasStroke(e.pointerId, e.clientX, e.clientY);
});

window.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'mouse' && canvasStroke && canvasStroke.pointerId === e.pointerId) {
    endCanvasStroke();
  }
});

canvas.addEventListener('pointerup', (e) => {
  if (e.pointerType !== 'touch') return;
  activeTouches.delete(e.pointerId);
  if (canvasStroke && canvasStroke.pointerId === e.pointerId) {
    endCanvasStroke();
    isPointerOverCanvas = false;
    ghostMesh.visible = false;
    hoverHighlight.visible = false;
    return;
  }
  if (touchTapCandidate && touchTapCandidate.id === e.pointerId) {
    const dist = Math.hypot(e.clientX - touchTapCandidate.x, e.clientY - touchTapCandidate.y);
    const dt = performance.now() - touchTapCandidate.time;
    touchTapCandidate = null;
    if (dist <= 10 && dt <= 380) {
      if (activeMobileSheet) {
        setMobileSheet(null);
        return;
      }
      executeToolAtClientPos(e.clientX, e.clientY);
      isPointerOverCanvas = false;
      ghostMesh.visible = false;
      hoverHighlight.visible = false;
    }
  }
});

canvas.addEventListener('pointercancel', (e) => {
  if (e.pointerType === 'touch') {
    activeTouches.delete(e.pointerId);
    touchTapCandidate = null;
  }
  if (canvasStroke && canvasStroke.pointerId === e.pointerId) {
    endCanvasStroke();
  }
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  const tag = e.target.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    if (e.shiftKey) performRedo();
    else performUndo();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
    e.preventDefault();
    performRedo();
    return;
  }

  const key = e.key.toLowerCase();
  if (key === 'r') {
    rotY = (rotY + 1) % 4;
    updateOrientationHUD();
    updateGhostAndHover();
  } else if (key === 't') {
    tilt = (tilt + 1) % 3;
    updateOrientationHUD();
    updateGhostAndHover();
  } else if (key === 'x' || e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    if (currentHoverBrick) {
      handleEraseBrick(currentHoverBrick);
    } else if (key === 'x') {
      setMode(currentMode === 'erase' ? 'build' : 'erase');
    }
  } else if (key === '1') {
    setMode('build');
  } else if (key === 'b') {
    setMode('paint');
  } else if (key === 'e') {
    setMode('erase');
  } else if (key === 'i') {
    setMode('eyedropper');
  } else if (key === 'g') {
    document.getElementById('btn-grid').click();
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// =========================================================================
// 16. INITIALIZATION & RENDER LOOP
// =========================================================================
rebuildBaseplate();
syncBaseplateControlsUI();
renderCategoryPills();
renderBrickCatalog();
renderColorPalette();
selectColor('s_red');
selectBrickDef('brick_2x4');
updateOrientationHUD();

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  if (shadowDirty) {
    renderer.shadowMap.needsUpdate = true;
    shadowDirty = false;
  }
  renderer.render(scene, camera);
}
animate();

