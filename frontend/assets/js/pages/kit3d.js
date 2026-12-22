// Hướng dẫn 3D dùng chung cho mọi dự án trong thư viện: huong-dan-3d/du-an.html?id=<id dự án>
// Mô hình dựng bằng code từ khối cơ bản theo dữ liệu trong core/guides3d.js (không cần file mô hình).
// Bước 0 luôn là "Chuẩn bị & làm sạch"; bước cuối luôn là "Hoàn thành". Mỗi bước = trạng thái đích của từng vật thể.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';

const AI4G = window.AI4G;
const P = Math.PI, D = P / 180;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const projectId = new URLSearchParams(location.search).get('id') || '';
const G = AI4G.guides3d?.[projectId];
const tag = AI4G.catalog.get(projectId);
if (!G || !tag) {
  $('loading').textContent = 'Dự án này chưa có hướng dẫn 3D.';
  throw new Error('no 3D guide for ' + projectId);
}
document.title = `AI 4 Green – Hướng dẫn 3D: ${G.title}`;
$('kicker').innerHTML = `<i class="ri-box-3-line" aria-hidden="true"></i> Hướng dẫn 3D · ${esc(G.title)}`;

// ---------------------------------------------------------------------------
// 1) CẢNH
// ---------------------------------------------------------------------------
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
stage.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#e9f2ee');
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.8;
const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 200);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.maxPolarAngle = P * 0.48;
controls.minDistance = 1.2;
controls.maxDistance = 30;
controls.autoRotateSpeed = 1.6;

const sun = new THREE.DirectionalLight('#ffffff', 2.2);
sun.position.set(4, 9, 5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, far: 40 });
sun.shadow.bias = -0.0004;
sun.shadow.radius = 5;
scene.add(sun, new THREE.HemisphereLight('#ffffff', '#b8d8c6', 0.5));

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
// Bàn cắt xanh có lưới: 1 đơn vị = 10 cm
const matTex = canvasTex(1024, 1024, (g, w) => {
  g.fillStyle = '#2f7d5c'; g.fillRect(0, 0, w, w);
  for (let i = 0; i <= 20; i++) {
    const x = i * w / 20;
    g.strokeStyle = i % 10 === 0 ? 'rgba(255,255,255,.35)' : i % 5 === 0 ? 'rgba(255,255,255,.2)' : 'rgba(255,255,255,.09)';
    g.lineWidth = i % 10 === 0 ? 3 : 1.5;
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, w); g.moveTo(0, x); g.lineTo(w, x); g.stroke();
  }
}, [12, 9]);
const table = new THREE.Mesh(new THREE.PlaneGeometry(24, 18), new THREE.MeshStandardMaterial({ map: matTex, roughness: 0.85 }));
table.rotation.x = -P / 2;
table.position.z = -1.5;
table.receiveShadow = true;
scene.add(table);

// ---------------------------------------------------------------------------
// 2) THƯ VIỆN VẬT LIỆU (gốc toạ độ ở đáy, giữa vật; vật dài nằm dọc trục x)
//    userData.paint: đổi màu khi tô · userData.cut: ẩn khi cắt (k=1) · userData.grow: hiện khi g=1
// ---------------------------------------------------------------------------
const mesh = (geo, mtl, setup) => { const m = new THREE.Mesh(geo, mtl); setup?.(m); return m; };
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
const phys = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 0.4, ...o });
const paint = (m) => { m.userData.paint = true; return m; };
const flag = (m, k) => { m.userData[k] = true; return m; };
const group = (...kids) => { const g = new THREE.Group(); kids.forEach((k) => k && g.add(k)); return g; };
const lathe = (pts, seg = 64) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const metal = () => std('#d4dbe3', { metalness: 1, roughness: 0.25 });
const wood = () => std('#d9b382', { roughness: 0.8 });

const cardTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(120,80,40,.12)'; g.lineWidth = 3;
  for (let y = 4; y < h; y += 10) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
}, [2, 2]);
const card = (c = '#c8a27a') => std(c, { map: cardTex, roughness: 0.9 });

const stripes = (a, b, n = 8, vertical = false) => canvasTex(256, 256, (g, w, h) => {
  for (let i = 0; i < n; i++) {
    g.fillStyle = i % 2 ? b : a;
    if (vertical) g.fillRect(i * w / n, 0, w / n + 1, h); else g.fillRect(0, i * h / n, w, h / n + 1);
  }
});
const TEX = {
  wrap: () => canvasTex(256, 128, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h);
    ['#ef4444', '#f59e0b', '#fde68a', '#ef4444'].forEach((c, i, a) => gr.addColorStop(i / (a.length - 1), c));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.85)'; g.font = '700 46px "Baloo 2", sans-serif'; g.textAlign = 'center'; g.fillText('MÌ', w / 2, h / 2 + 16);
  }),
  weave: () => canvasTex(256, 256, (g, w) => {
    const n = 8, s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      g.fillStyle = (i + j) % 2 ? '#f59e0b' : '#dc2626'; g.fillRect(i * s, j * s, s, s);
      g.strokeStyle = 'rgba(0,0,0,.18)'; g.strokeRect(i * s + 1, j * s + 1, s - 2, s - 2);
    }
  }),
  grid: () => canvasTex(512, 512, (g, w) => {
    g.fillStyle = '#d9b98f'; g.fillRect(0, 0, w, w);
    g.strokeStyle = 'rgba(0,0,0,.15)'; g.lineWidth = 2;
    for (let i = 0; i <= 12; i++) { const x = i * w / 12; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, w); g.moveTo(0, x); g.lineTo(w, x); g.stroke(); }
    g.strokeStyle = '#111'; g.lineWidth = 6;
    g.beginPath(); g.moveTo(w / 2, 8); g.lineTo(w / 2, w - 8); g.moveTo(8, w / 2); g.lineTo(w - 8, w / 2); g.stroke();
    g.fillStyle = '#111'; g.font = '700 34px "Baloo 2", sans-serif'; g.fillText('x', w - 34, w / 2 - 12); g.fillText('y', w / 2 + 12, 34); g.fillText('O', w / 2 + 8, w / 2 + 34);
  }),
  money: () => canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#86efac'; g.fillRect(0, 0, w, h); g.strokeStyle = '#15803d'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = '#15803d'; g.font = '800 48px "Baloo 2", sans-serif'; g.textAlign = 'center'; g.fillText('10.000', w / 2, h / 2 + 16);
  }),
  fringe: () => canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = '#a87b4f'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(60,35,10,.45)'; g.lineWidth = 3;
    for (let x = 6; x < w; x += 12) { g.beginPath(); g.moveTo(x, h * 0.25); g.lineTo(x, h); g.stroke(); }
  }, [3, 1]),
  milk: () => canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#f8fafc'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#3b82f6'; g.beginPath(); g.moveTo(0, h * 0.62);
    for (let x = 0; x <= w; x += 8) g.lineTo(x, h * 0.62 + Math.sin(x / 22) * 10);
    g.lineTo(w, h); g.lineTo(0, h); g.fill();
    g.fillStyle = '#1d4ed8'; g.font = '800 64px "Baloo 2", sans-serif'; g.textAlign = 'center'; g.fillText('SỮA', w / 2, h * 0.42);
  }),
};

function knurled(r, h) {
  const geo = new THREE.CylinderGeometry(r, r, h, 96, 1, true);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const k = Math.round(((Math.atan2(z, x) + P) / (2 * P)) * 96) % 2 ? 1.035 : 1;
    pos.setX(i, x * k); pos.setZ(i, z * k);
  }
  geo.computeVertexNormals();
  return geo;
}
function starShape(r, ri, n = 5) {
  const s = new THREE.Shape();
  for (let i = 0; i <= n * 2; i++) {
    const a = P / 2 + (i * P) / n, rr = i % 2 ? ri : r;
    i ? s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  return s;
}
const shadowAll = (o) => o.traverse((m) => { if (m.isMesh && !m.userData.noShadow) { m.castShadow = true; m.receiveShadow = true; } });

const KINDS = {
  bottle({ water = false, label = '#10b981', capc = '#16a34a' }) {
    const pet = phys('#e6f6ff', { roughness: 0.06, transmission: 1, thickness: 0.06, ior: 1.5, clearcoat: 1, side: THREE.DoubleSide });
    const body = mesh(lathe([[0.001, 0.02], [0.12, 0], [0.24, 0.01], [0.3, 0.04], [0.33, 0.2], [0.33, 1.22], [0.28, 1.46], [0.155, 1.72], [0.135, 1.8], [0.135, 1.9]]), pet);
    body.userData.noShadow = true;
    const band = paint(mesh(new THREE.CylinderGeometry(0.334, 0.334, 0.36, 48, 1, true), std(label, { roughness: 0.45 }), (m) => { m.position.y = 0.9; }));
    const cap = flag(mesh(knurled(0.15, 0.12), phys(capc), (m) => { m.position.y = 1.96; }), 'cut');
    const w = water ? flag(mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.1, 32), phys('#7dd3fc', { transmission: 0.6, transparent: true, opacity: 0.55, roughness: 0.1 }), (m) => { m.position.y = 0.6; m.userData.noShadow = true; }), 'grow') : null;
    return group(body, band, cap, w);
  },
  cap({ c = '#2563eb', arrow = false }) {
    const m = phys(c);
    const top = paint(mesh(new THREE.CircleGeometry(0.15, 40), m, (t) => { t.rotation.x = -P / 2; t.position.y = 0.11; }));
    const g = group(paint(mesh(knurled(0.15, 0.11), m, (t) => { t.position.y = 0.055; })), top);
    if (arrow) g.add(mesh(new THREE.ShapeGeometry(starShape(0.09, 0.03, 3)), std('#111'), (t) => { t.rotation.x = -P / 2; t.position.y = 0.112; }));
    return g;
  },
  milk({ s = 1 }) {
    const w = 0.7 * s, h = 1.5 * s;
    const body = paint(mesh(new THREE.BoxGeometry(w, h, w), std('#ffffff', { map: TEX.milk() }), (m) => { m.position.y = h / 2; }));
    const roof = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, 0.4 * s)]);
    const gable = flag(paint(mesh(new THREE.ExtrudeGeometry(roof, { depth: w, bevelEnabled: false }), std('#f8fafc'), (m) => { m.position.set(0, h, -w / 2); })), 'cut');
    const spout = flag(mesh(new THREE.CylinderGeometry(0.07 * s, 0.07 * s, 0.06, 20), phys('#2563eb'), (m) => { m.position.set(0, h + 0.2 * s, w / 4); m.rotation.x = -0.9; }), 'cut');
    return group(body, gable, spout);
  },
  box({ w = 1, h = 1, d = 1, c = '#c8a27a', cut = [], t = 0.03 }) {
    const M = card(c), g = group();
    const face = (k, geo, pos) => {
      const m = paint(mesh(geo, M, (x) => x.position.set(...pos)));
      if (cut.includes(k)) flag(m, 'cut');
      g.add(m);
    };
    face('bottom', new THREE.BoxGeometry(w, t, d), [0, t / 2, 0]);
    face('t', new THREE.BoxGeometry(w, t, d), [0, h - t / 2, 0]);
    face('f', new THREE.BoxGeometry(w, h, t), [0, h / 2, d / 2 - t / 2]);
    face('b', new THREE.BoxGeometry(w, h, t), [0, h / 2, -d / 2 + t / 2]);
    face('l', new THREE.BoxGeometry(t, h, d), [-w / 2 + t / 2, h / 2, 0]);
    face('r', new THREE.BoxGeometry(t, h, d), [w / 2 - t / 2, h / 2, 0]);
    return g;
  },
  // Tấm mỏng nằm ngang (bìa, giấy, túi, vỏ bim bim…); vertical: dựng đứng mặt hướng +z
  sheet({ w = 1, d = 1, c = '#c8a27a', o = 1, shiny = false, tex, t = 0.015, cardboard = false, vertical = false, grow, pivot }) {
    const map = tex ? TEX[tex]() : null;
    const M = cardboard ? card(c) : std(c, { map, transparent: o < 1, opacity: o, side: THREE.DoubleSide, metalness: shiny ? 0.9 : 0, roughness: shiny ? 0.25 : 0.7 });
    const m = paint(mesh(new THREE.BoxGeometry(w, t, d), M, (x) => { x.position.y = t / 2; if (o < 1) x.userData.noShadow = true; }));
    const g = group(m);
    if (grow === 'star') g.add(flag(mesh(new THREE.ShapeGeometry(starShape(0.35, 0.15)), std('#334155', { transparent: true, opacity: 0.75 }), (x) => { x.rotation.x = -P / 2; x.position.y = t + 0.002; }), 'grow'));
    if (pivot === 'left') g.position.x = w / 2; // bản lề ở mép trái (cánh cửa)
    if (vertical) { const v = group(g); g.rotation.x = P / 2; return group(v); }
    return g;
  },
  nylon({ c = '#ef4444' }) {
    const geo = new THREE.PlaneGeometry(1.1, 1.3, 10, 12);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 7) * 0.025 + Math.cos(pos.getY(i) * 6) * 0.02);
    geo.computeVertexNormals();
    return group(paint(mesh(geo, phys(c, { transparent: true, opacity: 0.8, side: THREE.DoubleSide, roughness: 0.3 }), (m) => { m.rotation.x = -P / 2; m.position.y = 0.04; m.userData.noShadow = true; })));
  },
  wrap({ c = '#e2e8f0' }) {
    return group(paint(mesh(new THREE.BoxGeometry(0.7, 0.04, 0.45), std(c, { map: TEX.wrap(), metalness: 0.6, roughness: 0.3 }), (m) => { m.position.y = 0.02; })));
  },
  pbag({ c = '#b08356' }) {
    const b = paint(mesh(new THREE.BoxGeometry(0.8, 1, 0.45), card(c), (m) => { m.position.y = 0.5; }));
    const hnd = mesh(new THREE.TorusGeometry(0.16, 0.015, 8, 24, P), std('#7c5a3a'), (m) => { m.position.y = 1; });
    return group(b, hnd);
  },
  cup({ rt = 0.38, rb = 0.28, h = 0.9, c = '#ffffff', clear = false, soil = false, sprout = false }) {
    const M = clear ? phys(c, { transmission: 0.85, roughness: 0.08, thickness: 0.02, side: THREE.DoubleSide }) : std(c, { side: THREE.DoubleSide, roughness: 0.55 });
    const g = group(
      paint(mesh(new THREE.CylinderGeometry(rt, rb, h, 40, 1, true), M, (m) => { m.position.y = h / 2; })),
      paint(mesh(new THREE.CircleGeometry(rb, 40), M, (m) => { m.rotation.x = -P / 2; m.position.y = 0.01; })),
      paint(mesh(new THREE.TorusGeometry(rt, 0.015, 8, 40), M, (m) => { m.rotation.x = P / 2; m.position.y = h; })),
    );
    if (clear) g.children.forEach((m) => { m.userData.noShadow = true; });
    if (soil) g.add(mesh(new THREE.CylinderGeometry(rt * 0.93, rb, h * 0.8, 32), std('#5b3a1e', { roughness: 1 }), (m) => { m.position.y = h * 0.4; }));
    if (sprout) {
      const leaf = std('#22c55e');
      const sp = group(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 8), leaf, (m) => { m.position.y = 0.15; }),
        mesh(new THREE.SphereGeometry(0.07, 12, 8), leaf, (m) => { m.scale.set(1, 0.35, 0.6); m.position.set(0.06, 0.3, 0); }),
        mesh(new THREE.SphereGeometry(0.07, 12, 8), leaf, (m) => { m.scale.set(1, 0.35, 0.6); m.position.set(-0.06, 0.3, 0); }));
      sp.position.y = h * 0.8;
      g.add(flag(sp, 'grow'));
    }
    return g;
  },
  can({ c = '#ef4444' }) {
    const al = metal();
    return group(
      mesh(lathe([[0.001, 0], [0.26, 0], [0.33, 0.08], [0.33, 1.1], [0.27, 1.2], [0.001, 1.2]], 48), al),
      paint(mesh(new THREE.CylinderGeometry(0.334, 0.334, 0.8, 48, 1, true), std(c, { metalness: 0.4, roughness: 0.35 }), (m) => { m.position.y = 0.6; })),
      flag(mesh(new THREE.TorusGeometry(0.06, 0.015, 8, 20), al, (m) => { m.rotation.x = P / 2; m.position.set(0, 1.21, 0.1); }), 'cut'),
    );
  },
  wheel({ r = 0.33 }) { // đáy lon nhôm cắt rời: đĩa bạc, mặt hướng +z
    return group(mesh(new THREE.CylinderGeometry(r, r, 0.1, 40), metal(), (m) => { m.rotation.x = P / 2; }),
      mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 16), std('#475569'), (m) => { m.rotation.x = P / 2; }));
  },
  disc({ r = 1, h = 0.05, c = '#c8a27a' }) {
    return group(paint(mesh(new THREE.CylinderGeometry(r, r, h, 64), card(c), (m) => { m.position.y = h / 2; })));
  },
  stick({ l = 1.5, w = 0.18, t = 0.025, c = '#d9b382' }) {
    const M = std(c, { roughness: 0.8 });
    return group(paint(mesh(new THREE.BoxGeometry(l - w, t, w), M)),
      ...[1, -1].map((s) => paint(mesh(new THREE.CylinderGeometry(w / 2, w / 2, t, 20), M, (m) => { m.position.x = s * (l - w) / 2; }))));
  },
  skewer({ l = 2, c = '#d9b382', w = 0.014 }) {
    const M = std(c, { roughness: 0.8 });
    return group(paint(mesh(new THREE.CylinderGeometry(w, w, l * 0.95, 10), M, (m) => { m.rotation.z = P / 2; m.position.x = -l * 0.025; })),
      paint(mesh(new THREE.ConeGeometry(w, l * 0.05, 10), M, (m) => { m.rotation.z = -P / 2; m.position.x = l * 0.475; })));
  },
  tube({ r = 0.2, h = 1, c = '#b98b5e' }) {
    return group(paint(mesh(new THREE.CylinderGeometry(r, r, h, 32, 1, true), card(c), (m) => { m.material.side = THREE.DoubleSide; m.position.y = h / 2; })));
  },
  ball({ r = 0.08, c = '#93c5fd', glass = true }) {
    return group(paint(mesh(new THREE.SphereGeometry(r, 24, 16), glass ? phys(c, { transmission: 0.7, roughness: 0.05, thickness: r }) : phys(c), (m) => { m.position.y = r; })));
  },
  cone({ r = 0.7, h = 2, c = '#d6b48a', tex, open = false }) {
    const M = tex ? std('#ffffff', { map: TEX[tex](), side: THREE.DoubleSide, roughness: 0.9 }) : card(c);
    return group(paint(mesh(new THREE.ConeGeometry(r, h, 48, 1, open), M, (m) => { m.position.y = h / 2; })));
  },
  star({ r = 1, ri = 0.42, d = 0.05, c = '#facc15', hole = false }) {
    const s = starShape(r, ri);
    if (hole) s.holes.push(new THREE.Path(starShape(r * 0.72, ri * 0.72).getPoints().reverse()));
    return group(paint(mesh(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }), hole ? card(c) : phys(c), (m) => { m.position.z = -d / 2; })));
  },
  flower({ r = 0.2, c = '#f9a8d4' }) {
    const s = new THREE.Shape();
    for (let i = 0; i <= 100; i++) {
      const a = (i / 100) * 2 * P, rr = r * (0.55 + 0.45 * Math.abs(Math.cos(2.5 * a)));
      i ? s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : s.moveTo(rr, 0);
    }
    return group(paint(mesh(new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false }), phys(c, { transmission: 0.3 }))),
      mesh(new THREE.SphereGeometry(r * 0.22, 12, 8), std('#facc15'), (m) => { m.position.z = 0.03; }));
  },
  torus({ r = 0.12, t = 0.03, c = '#cbd5e1', arc = 2 * P, shiny = true }) {
    return group(paint(mesh(new THREE.TorusGeometry(r, t, 12, 40, arc), shiny ? std(c, { metalness: 0.9, roughness: 0.2 }) : std(c))));
  },
  band({ r = 0.36, h = 0.14, c = '#ef4444' }) { // vòng cắt từ thân cốc nhựa, nằm ngang
    return group(paint(mesh(new THREE.CylinderGeometry(r, r * 0.96, h, 40, 1, true), phys(c, { transmission: 0.5, side: THREE.DoubleSide, roughness: 0.1 }))));
  },
  envelope({ c = '#dc2626' }) {
    const body = paint(mesh(new THREE.BoxGeometry(0.9, 1.4, 0.03), card(c), (m) => { m.position.y = 0.7; }));
    const tri = new THREE.Shape([new THREE.Vector2(-0.45, 0), new THREE.Vector2(0.45, 0), new THREE.Vector2(0, -0.45)]);
    const flap = mesh(new THREE.ShapeGeometry(tri), std('#f59e0b', { side: THREE.DoubleSide }), (m) => { m.position.set(0, 1.4, 0.017); });
    const loc = mesh(new THREE.CircleGeometry(0.16, 32), std('#facc15'), (m) => { m.position.set(0, 0.7, 0.017); });
    return group(body, flap, loc);
  },
  dome({ r = 1, c = '#ef4444' }) {
    return group(paint(mesh(new THREE.SphereGeometry(r, 40, 16, 0, 2 * P, 0, P / 2.2), phys(c, { side: THREE.DoubleSide, roughness: 0.3 }), (m) => { m.scale.y = 0.6; })));
  },
  balloon({ r = 1 }) {
    const pts = [[0.25, 0], [0.4, 0.15], [0.8, 0.6], [1, 1.1], [0.95, 1.5], [0.7, 1.85], [0.3, 2.02], [0.001, 2.05]].map(([a, b]) => [a * r, b * r]);
    return group(paint(mesh(lathe(pts, 48), std('#ffffff', { map: stripes('#f97316', '#facc15', 12, true), side: THREE.DoubleSide, roughness: 0.8 }))));
  },
  spiral({ r = 0.07, l = 1, c = '#f472b6' }) {
    const pts = Array.from({ length: 120 }, (_, i) => new THREE.Vector3(Math.cos(i * 0.5) * r, -(i / 119) * l, Math.sin(i * 0.5) * r));
    return group(paint(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 240, 0.018, 6), std(c, { roughness: 0.8 }))));
  },
  book({ w = 1.4, d = 1, h = 0.25, c = '#2563eb' }) {
    return group(mesh(new THREE.BoxGeometry(w, h, d), std(c), (m) => { m.position.y = h / 2; }),
      mesh(new THREE.BoxGeometry(w * 0.97, h * 0.8, d * 0.98), std('#f8fafc'), (m) => { m.position.set(0.03, h / 2, 0); }));
  },
  chan({ l = 1.5, w = 0.36, wall = 0.12 }) { // máng chữ U nằm dọc trục x
    const M = card();
    return group(mesh(new THREE.BoxGeometry(l, 0.02, w), M, (m) => { m.position.y = 0.01; }),
      ...[1, -1].map((s) => mesh(new THREE.BoxGeometry(l, wall, 0.02), M, (m) => { m.position.set(0, wall / 2, s * w / 2); })));
  },
  clay({ r = 0.12, c = '#a3e635' }) {
    return group(paint(mesh(new THREE.SphereGeometry(r, 20, 12), std(c, { roughness: 0.95 }), (m) => { m.scale.y = 0.6; m.position.y = r * 0.5; })));
  },
  torch() {
    return group(mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.8, 24), std('#1f2937'), (m) => { m.rotation.x = P / 2; }),
      mesh(new THREE.CircleGeometry(0.11, 24), std('#fef9c3', { emissive: '#fde047', emissiveIntensity: 2 }), (m) => { m.position.z = 0.401; }),
      flag(mesh(new THREE.ConeGeometry(0.6, 1.6, 32, 1, true), new THREE.MeshBasicMaterial({ color: '#fde68a', transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }), (m) => { m.rotation.x = -P / 2; m.position.z = 1.2; m.userData.noShadow = true; }), 'grow'));
  },
  seat({ c = '#f97316' }) { // ghế chữ U bằng bìa
    const M = card(c);
    return group(mesh(new THREE.BoxGeometry(0.3, 0.03, 0.22), M), ...[1, -1].map((s) => mesh(new THREE.BoxGeometry(0.03, 0.22, 0.22), M, (m) => { m.position.set(s * 0.15, 0.11, 0); })));
  },
  pen({ c = '#2563eb', l = 1.3 }) {
    return group(paint(mesh(new THREE.CylinderGeometry(0.045, 0.045, l, 6), std(c), (m) => { m.position.y = l / 2; })),
      mesh(new THREE.ConeGeometry(0.045, 0.12, 6), std('#fde68a'), (m) => { m.position.y = l + 0.06; }));
  },
  totebag({ tex = 'wrap', lining = false }) {
    const g = group(paint(mesh(new THREE.BoxGeometry(1.6, 1.4, 0.45), std('#ffffff', { map: TEX[tex](), metalness: tex === 'wrap' ? 0.5 : 0, roughness: 0.4 }), (m) => { m.position.y = 0.7; })));
    if (lining) g.add(mesh(new THREE.BoxGeometry(1.5, 0.08, 0.4), std('#1e3a8a', { roughness: 0.9 }), (m) => { m.position.y = 1.4; }));
    return g;
  },
  handle({ r = 0.42, c = '#2563eb' }) {
    return group(mesh(new THREE.TorusGeometry(r, 0.035, 8, 32, P), std(c, { roughness: 0.9 })));
  },
  water({ w = 6, d = 4 }) {
    return group(mesh(new THREE.BoxGeometry(w, 0.2, d), phys('#38bdf8', { transparent: true, opacity: 0.5, roughness: 0.05, transmission: 0.3 }), (m) => { m.position.y = 0.1; m.userData.noShadow = true; }));
  },
  // Dây chỉ: đầu a/b là toạ độ [x,y,z] hoặc [id vật, [dx,dy,dz]] để dây đi theo vật
  str({ c = '#f8fafc', w = 0.008 }) {
    return group(mesh(new THREE.CylinderGeometry(w, w, 1, 8), std(c, { roughness: 0.9 }), (m) => { m.position.y = 0.5; }));
  },
};
// ab:[[a],[b]]: vật dài dọc trục x (gốc ở giữa) hoặc dọc trục y (gốc ở đáy) đặt nối 2 điểm
const AXIS_Y = new Set(['tube', 'cone']);
const DEFAULT_LEN = { stick: 1.5, skewer: 2, chan: 1.5, tube: 1, cone: 2 };
const LABEL = {
  bottle: 'chai nhựa', cap: 'nắp chai', milk: 'hộp sữa', can: 'lon nhôm', cup: 'cốc', stick: 'que đè lưỡi', skewer: 'que xiên',
  wrap: 'vỏ mì / bim bim', nylon: 'túi nilon', pbag: 'túi giấy', disc: 'bìa tròn', box: 'hộp bìa', sheet: 'tấm bìa', tube: 'lõi giấy',
  ball: 'viên bi', book: 'cuốn sách', clay: 'đất nặn', torch: 'đèn pin', pen: 'bút', str: 'dây chỉ',
};

// ---------------------------------------------------------------------------
// 3) DỰNG CẢNH TỪ DỮ LIỆU
// ---------------------------------------------------------------------------
const parts = {};      // id -> { o: Object3D, kind, def, root }
const order = [];
for (const [id, kind, args = {}, at = [0, 0, 0], rot = [0, 0, 0], extra = {}] of G.parts) {
  if (!KINDS[kind]) throw new Error('Chưa có loại vật liệu: ' + kind);
  const inner = KINDS[kind](args);
  shadowAll(inner);
  const o = new THREE.Group();
  o.add(inner);
  scene.add(o);
  let p = at, r = rot;
  if (args.ab) { // đặt vật dài giữa hai điểm a→b, tự co giãn theo chiều dài
    const a = new THREE.Vector3(...args.ab[0]), b = new THREE.Vector3(...args.ab[1]);
    const dir = b.clone().sub(a), alongY = AXIS_Y.has(kind);
    const q = new THREE.Quaternion().setFromUnitVectors(alongY ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0), dir.clone().normalize());
    if (args.roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), args.roll * D)); // que nằm phẳng
    const e = new THREE.Euler().setFromQuaternion(q);
    p = (alongY ? a : a.clone().add(b).multiplyScalar(0.5)).toArray();
    r = [e.x / D, e.y / D, e.z / D];
    const base = args.l || args.h || DEFAULT_LEN[kind];
    if (alongY) inner.scale.y = dir.length() / base; else inner.scale.x = dir.length() / base;
  }
  const size = new THREE.Box3().setFromObject(inner).getSize(new THREE.Vector3());
  parts[id] = { o, inner, kind, args, at: p, rot: r, hid: !!extra.hid || kind === 'str', name: extra.n, size, R: size.length() / 2 };
  order.push(id);
}
const match = (pat) => (pat.endsWith('*') ? order.filter((id) => id.startsWith(pat.slice(0, -1))) : parts[pat] ? [pat] : []);
const expand = (list = []) => [...new Set(list.flatMap(match))];

// Khay vật liệu phía sau bàn: vật chưa dùng nằm theo nhóm cùng loại
const tray = {};
{
  const groups = new Map();
  order.filter((id) => !parts[id].hid).forEach((id) => {
    const p = parts[id], key = p.kind + JSON.stringify({ ...p.args, ab: 0 });
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(id);
  });
  const FLAT = new Set(['stick', 'skewer', 'sheet', 'disc', 'wrap', 'nylon', 'star', 'book', 'chan', 'flower', 'seat']);
  let x = -4.5, z = -3.2;
  for (const ids of groups.values()) {
    const size = parts[ids[0]].size;
    const flat = FLAT.has(parts[ids[0]].kind);
    const fw = Math.max(size.x, 0.35), fd = Math.max(size.z, 0.35);
    const cols = flat ? 1 : Math.ceil(Math.sqrt(ids.length * fd / fw));
    const width = flat ? fw : cols * (fw + 0.08);
    if (x + width > 5.5) { x = -4.5; z -= 1.9; }
    ids.forEach((id, i) => {
      tray[id] = flat
        ? [x + fw / 2 + (i % 3) * 0.04, i * (size.y + 0.004), z]
        : [x + (i % cols) * (fw + 0.08) + fw / 2, 0, z - Math.floor(i / cols) * (fd + 0.08)];
    });
    x += width + 0.35;
  }
}

// Trạng thái từng bước: p vị trí, r góc (độ), s tỉ lệ, c màu, o hiện, k đã cắt, g "mọc"/có nước
const steps = G.steps;
const S0 = {};
order.forEach((id) => {
  const p = parts[id];
  S0[id] = { p: p.hid ? p.at : tray[id], r: p.hid ? p.rot : [0, 0, 0], s: [1, 1, 1], c: null, o: p.hid ? 0 : 1, k: 0, g: 0 };
});
const STATES = [S0];
const ALL = [{ kind: 'clean' }, ...steps, { kind: 'done' }];
for (let i = 1; i < ALL.length; i++) {
  const prev = STATES[i - 1], st = ALL[i], next = {};
  order.forEach((id) => { next[id] = { ...prev[id] }; });
  if (st.kind === 'done') {
    order.forEach((id) => { if (!G.keepTray?.includes(id) && next[id].o && next[id].p === tray[id]) next[id] = { ...next[id], o: 0 }; });
  }
  expand(st.p).forEach((id) => { Object.assign(next[id], { p: parts[id].at, r: parts[id].rot, o: 1 }); });
  for (const [pat, v] of Object.entries(st.set || {})) {
    expand([pat]).forEach((id) => {
      const n = next[id];
      if (v.dp) n.p = n.p.map((x, j) => x + v.dp[j]);
      Object.assign(n, Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'dp')));
    });
  }
  STATES.push(next);
}

// ---------------------------------------------------------------------------
// 4) DỤNG CỤ (chỉ hiện khi đang diễn bước)
// ---------------------------------------------------------------------------
const TOOL = {};
{
  const orange = phys('#f97316'), steel = metal();
  const blade = () => mesh(new THREE.BoxGeometry(0.5, 0.012, 0.05), steel, (m) => { m.position.x = 0.25; });
  const half = (s) => { const g = group(blade(), mesh(new THREE.TorusGeometry(0.07, 0.022, 8, 20), orange, (m) => { m.rotation.x = P / 2; m.position.x = -0.1; })); g.userData.side = s; return g; };
  TOOL.scissors = group(half(1), half(-1));
  TOOL.glue = group(mesh(new THREE.BoxGeometry(0.4, 0.14, 0.09), phys('#2563eb')), mesh(new THREE.BoxGeometry(0.1, 0.3, 0.08), phys('#2563eb'), (m) => { m.position.set(-0.12, -0.18, 0); }),
    mesh(new THREE.ConeGeometry(0.03, 0.14, 12), steel, (m) => { m.rotation.z = P / 2; m.position.x = 0.27; }), mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.3, 10), std('#f8fafc', { transparent: true, opacity: 0.8 }), (m) => { m.rotation.z = P / 2; m.position.x = -0.35; }));
  TOOL.tape = group(mesh(new THREE.TorusGeometry(0.15, 0.06, 12, 32), phys('#fff4c2', { transmission: 0.3, roughness: 0.25 })));
  TOOL.brush = group(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 10), wood(), (m) => { m.position.y = 0.3; }), mesh(new THREE.ConeGeometry(0.04, 0.12, 12), std('#1f2937'), (m) => { m.rotation.x = P; m.position.y = -0.04; }));
  TOOL.pencil = group(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 6), std('#facc15'), (m) => { m.position.y = 0.36; }), mesh(new THREE.ConeGeometry(0.03, 0.1, 6), std('#fde68a'), (m) => { m.rotation.x = P; m.position.y = 0.03; }));
  TOOL.awl = group(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.22, 12), phys('#ef4444'), (m) => { m.position.y = 0.34; }), mesh(new THREE.ConeGeometry(0.012, 0.24, 8), steel, (m) => { m.rotation.x = P; m.position.y = 0.12; }));
  TOOL.needle = group(mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.4, 6), steel, (m) => { m.position.y = 0.2; }));
  TOOL.cutter = group(mesh(new THREE.BoxGeometry(0.4, 0.06, 0.09), phys('#facc15')), mesh(new THREE.BoxGeometry(0.16, 0.012, 0.06), steel, (m) => { m.position.x = 0.27; }));
  TOOL.hand = group(mesh(new THREE.SphereGeometry(0.12, 16, 12), std('#fcd9b8'), (m) => { m.scale.set(1, 0.7, 1.2); }));
  Object.values(TOOL).forEach((t) => { shadowAll(t); t.visible = false; scene.add(t); });
}
// Bọt nước (bước làm sạch) + giấy màu (hoàn thành)
const bubbles = Array.from({ length: 50 }, () => {
  const m = mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshPhysicalMaterial({ color: '#e0f2fe', transmission: 0.9, roughness: 0, transparent: true, opacity: 0.6 }));
  m.visible = false; scene.add(m); m.userData = { life: 0 }; return m;
});
const confetti = Array.from({ length: 80 }, (_, i) => {
  const m = mesh(new THREE.PlaneGeometry(0.08, 0.14), new THREE.MeshBasicMaterial({ color: ['#22c55e', '#f59e0b', '#3b82f6', '#ec4899', '#facc15'][i % 5], side: THREE.DoubleSide }));
  m.visible = false; scene.add(m); m.userData = { v: new THREE.Vector3() }; return m;
});

// ---------------------------------------------------------------------------
// 5) DIỄN HOẠT
// ---------------------------------------------------------------------------
const clamp = (x) => Math.min(1, Math.max(0, x));
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const lerp = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), eul = new THREE.Euler();
const toQ = (q, r) => q.setFromEuler(eul.set(r[0] * D, r[1] * D, r[2] * D));
const baseColor = {};
order.forEach((id) => {
  parts[id].o.traverse((m) => { if (m.isMesh && m.userData.paint) baseColor[m.uuid] = m.material.color.clone(); });
});
const tmpC = new THREE.Color();

function changed(a, b) { return JSON.stringify(a) !== JSON.stringify(b); }
const movers = ALL.map((_, k) => (k === 0 ? [] : order.filter((id) => changed(STATES[k - 1][id], STATES[k][id]))));
const DUR = ALL.map((st, k) => (k === 0 ? 3 : st.kind === 'done' ? 2.5 : Math.min(6, Math.max(1.8, 1.2 + movers[k].length * 0.22))));

function applyPart(id, a, b, u, straight) {
  const { o } = parts[id];
  const e = ease(u);
  const p = lerp(a.p, b.p, e);
  const dist = Math.hypot(...b.p.map((v, i) => v - a.p[i]));
  if (dist > 0.3 && a.o && b.o && !straight) p[1] += Math.sin(P * e) * Math.min(1.2, 0.3 + dist * 0.25);
  o.position.set(...p);
  toQ(q1, a.r); toQ(q2, b.r);
  o.quaternion.slerpQuaternions(q1, q2, e);
  let s = lerp(a.s, b.s, e);
  // hiện ra/biến mất: phóng to từ 0 / thu nhỏ về 0
  const pop = a.o === b.o ? b.o : b.o ? e : 1 - e;
  s = s.map((v) => v * Math.max(pop, 0.0001));
  o.scale.set(...s);
  o.visible = pop > 0.001;
  const k = u >= 0.5 ? b.k : a.k, g = u >= 0.5 ? b.g : a.g;
  o.traverse((m) => {
    if (!m.isMesh) return;
    if (m.userData.cut) m.visible = !k;
    if (m.userData.grow) m.visible = !!g;
    if (m.userData.paint) {
      const from = a.c ? tmpC.set(a.c).clone() : baseColor[m.uuid];
      const to = b.c ? new THREE.Color(b.c) : baseColor[m.uuid];
      m.material.color.copy(from).lerp(to, e);
    }
  });
}

// Dây chỉ: nối hai điểm (điểm có thể gắn vào vật khác)
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
function endPoint(v, spec) {
  if (typeof spec[0] === 'string') return v.set(...spec[1]).applyMatrix4(parts[spec[0]].o.matrixWorld);
  return v.set(...spec);
}
function updateStrings() {
  order.forEach((id) => {
    const p = parts[id];
    if (p.kind !== 'str' || !p.o.visible) return;
    p.o.updateMatrixWorld();
    endPoint(_a, p.args.a); endPoint(_b, p.args.b);
    const dir = _b.clone().sub(_a), len = dir.length();
    p.o.position.copy(_a);
    p.o.quaternion.setFromUnitVectors(_up, dir.normalize());
    p.o.scale.set(1, len * p.o.scale.x, 1); // scale.x giữ hệ số hiện dần
  });
}

let cur = 0, t0 = performance.now(), last = performance.now(), camTween = null;
function pose(k, t) {
  const u = clamp(t / DUR[k]);
  const ms = movers[k], n = ms.length || 1;
  order.forEach((id) => {
    const i = ms.indexOf(id);
    if (k === 0 || i < 0) return applyPart(id, STATES[k][id], STATES[k][id], 1);
    // lần lượt từng vật: vật thứ i chạy trong khoảng [i/n*0.55, i/n*0.55+0.45]
    const st = (i / n) * 0.55;
    applyPart(id, STATES[k - 1][id], STATES[k][id], ALL[k].straight ? u : clamp((u - st) / 0.45), ALL[k].straight);
  });
  scene.updateMatrixWorld();
  updateStrings();
  animateTool(k, u, ms);
}

function animateTool(k, u, ms) {
  Object.values(TOOL).forEach((tl) => { tl.visible = false; });
  const name = ALL[k].tool;
  if (!name || !TOOL[name] || u >= 1 || !ms.length) return;
  const tl = TOOL[name];
  const i = Math.min(ms.length - 1, Math.floor(u * ms.length));
  const box = new THREE.Box3().setFromObject(parts[ms[i]].o);
  if (box.isEmpty()) return;
  const c = box.getCenter(new THREE.Vector3());
  const top = box.max.y;
  const w = performance.now() / 1000;
  tl.visible = true;
  tl.rotation.set(0, 0, 0);
  if (name === 'scissors') {
    tl.position.set(c.x + 0.3, top + 0.15, c.z + 0.2);
    tl.rotation.set(0, -0.6, -0.25);
    const open = 0.18 + 0.18 * Math.sin(w * 14);
    tl.children.forEach((h) => { h.rotation.y = h.userData.side * open; });
  } else if (name === 'glue') {
    tl.position.set(c.x - 0.25, top + 0.35 + Math.abs(Math.sin(w * 5)) * 0.1, c.z + 0.1);
    tl.rotation.z = -0.7;
  } else if (name === 'tape') {
    tl.position.set(c.x + Math.sin(w * 3) * 0.3, top + 0.2, c.z + 0.25);
    tl.rotation.set(0, 0, w * 3);
  } else if (name === 'brush') {
    tl.position.set(c.x + Math.sin(w * 7) * 0.25, top + 0.12, c.z + 0.3);
    tl.rotation.z = Math.sin(w * 7) * 0.3 - 0.4;
  } else if (name === 'pencil') {
    tl.position.set(c.x + Math.cos(w * 4) * 0.3, top + 0.02, c.z + Math.sin(w * 4) * 0.3);
    tl.rotation.z = -0.3;
  } else if (name === 'awl' || name === 'needle') {
    tl.position.set(c.x, top + 0.05 + Math.abs(Math.sin(w * 6)) * 0.3, c.z);
  } else if (name === 'cutter') {
    tl.position.set(c.x + Math.sin(w * 3) * 0.3, top + 0.06, c.z + 0.2);
    tl.rotation.y = 0.4;
  } else if (name === 'hand') {
    tl.position.set(c.x, top + 0.15 + Math.sin(w * 4) * 0.05, c.z + 0.15);
  }
}

function bbox(ids, k) {
  const b = new THREE.Box3();
  // dây thì khung cả vật nó buộc vào (vd. ngôi sao treo dưới dây)
  ids = [...new Set(ids.flatMap((id) => parts[id].kind === 'str'
    ? [id, ...[parts[id].args.a, parts[id].args.b].filter((sp) => typeof sp[0] === 'string').map((sp) => sp[0])] : [id]))];
  ids.forEach((id) => {
    const s = STATES[k][id];
    if (!s.o) return;
    if (parts[id].kind === 'str') { // dây: khung theo 2 đầu (gần đúng: bỏ qua xoay của vật được nối)
      const { a, b: e } = parts[id].args;
      [a, e].forEach((sp) => b.expandByPoint(typeof sp[0] === 'string'
        ? new THREE.Vector3(...STATES[k][sp[0]].p).add(new THREE.Vector3(...sp[1])) : new THREE.Vector3(...sp)));
      return;
    }
    const r = parts[id].R * Math.max(...s.s);
    b.expandByPoint(new THREE.Vector3(...s.p).addScalar(r)).expandByPoint(new THREE.Vector3(...s.p).addScalar(-r));
  });
  return b;
}
function camFor(k) {
  const st = ALL[k];
  let ids = k === 0 ? order.filter((id) => !parts[id].hid) : st.kind === 'done' ? order.filter((id) => STATES[k][id].o && parts[id].kind !== 'water') : (st.focus ? expand(st.focus) : movers[k]);
  if (!ids.length) ids = order;
  const b = bbox(ids, k);
  const c = b.getCenter(new THREE.Vector3()), R = Math.max(0.8, b.getSize(new THREE.Vector3()).length() / 2);
  const vf = camera.fov * D, hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect);
  const dist = R / Math.sin(Math.min(vf, hf) / 2) * 0.9; // vừa khung theo chiều hẹp hơn của màn hình
  const dir = new THREE.Vector3(0.45, 0.6, 1).normalize();
  return { p: c.clone().addScaledVector(dir, Math.min(26, dist)), t: c };
}

function goTo(k) {
  k = Math.max(0, Math.min(ALL.length - 1, k));
  cur = k; t0 = performance.now();
  const cam = camFor(k);
  camTween = { p0: camera.position.clone(), t0: controls.target.clone(), p1: cam.p, t1: cam.t, start: performance.now() };
  controls.autoRotate = ALL[k].kind === 'done';
  if (ALL[k].kind === 'done') launchConfetti(cam.t);
  renderPanel();
  speak();
}

function launchConfetti(at) {
  confetti.forEach((m) => {
    m.visible = true;
    m.position.set(at.x + (Math.random() - 0.5) * 2, at.y + 2 + Math.random() * 2, at.z + (Math.random() - 0.5) * 2);
    m.userData.v.set((Math.random() - 0.5) * 1.5, Math.random() * 2, (Math.random() - 0.5) * 1.5);
    m.rotation.set(Math.random() * 6, Math.random() * 6, 0);
  });
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  pose(cur, (now - t0) / 1000);
  if (camTween) {
    const u = ease(clamp((now - camTween.start) / 1200));
    camera.position.lerpVectors(camTween.p0, camTween.p1, u);
    controls.target.lerpVectors(camTween.t0, camTween.t1, u);
    if (u >= 1) camTween = null;
  }
  // bọt nước ở bước làm sạch
  bubbles.forEach((b) => {
    if (cur === 0 && b.userData.life <= 0 && Math.random() < 0.08) {
      const ids = order.filter((id) => !parts[id].hid);
      const p = tray[ids[Math.floor(Math.random() * ids.length)]];
      b.position.set(p[0] + (Math.random() - 0.5) * 0.5, p[1] + 0.1, p[2] + (Math.random() - 0.5) * 0.5);
      b.userData.life = 1.5; b.visible = true;
    }
    if (b.userData.life > 0) {
      b.userData.life -= dt;
      b.position.y += dt * 0.6;
      b.scale.setScalar(0.03 + (1.5 - b.userData.life) * 0.04);
      if (b.userData.life <= 0) b.visible = false;
    }
  });
  confetti.forEach((m) => {
    if (!m.visible) return;
    m.userData.v.y -= dt * 3;
    m.position.addScaledVector(m.userData.v, dt);
    m.rotation.x += dt * 4; m.rotation.y += dt * 3;
    if (m.position.y < 0) m.visible = false;
  });
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);

// ---------------------------------------------------------------------------
// 6) BẢNG NỘI DUNG: Làm – Hiểu, an toàn tự suy ra từ dụng cụ + nhãn dự án
// ---------------------------------------------------------------------------
const C = AI4G.catalog;
const STEAM = C.STEAM;
const hot = tag.tools.includes('hotglue');
const TOOL_RISK = { glue: hot ? 'hot' : null, cutter: 'blade', awl: 'point', needle: 'point', brush: tag.risk.includes('paint') ? 'paint' : null };
function risksOf(st, k) {
  const r = new Set(st.risk || []);
  if (TOOL_RISK[st.tool]) r.add(TOOL_RISK[st.tool]);
  if (st.tool === 'scissors' && tag.risk.includes('sharp') && movers[k].some((id) => ['can', 'bottle', 'cup'].includes(parts[id].kind))) r.add('sharp');
  if (movers[k].some((id) => parts[id].kind === 'skewer') && tag.risk.includes('point')) r.add('point');
  return [...r].filter((x) => C.RISKS[x]).map((x) => C.RISKS[x]);
}
const TOOL_NAME = { scissors: 'Kéo', glue: hot ? 'Súng bắn keo' : 'Keo dán', tape: 'Băng dính', brush: 'Màu + cọ', pencil: 'Bút chì', awl: 'Dùi', needle: 'Kim chỉ', cutter: 'Dao rọc giấy' };
function needOf(st, k) {
  if (st.need) return st.need;
  const count = {};
  movers[k].forEach((id) => {
    const a = STATES[k - 1][id], b = STATES[k][id];
    if (!b.o || (a.o && a.p !== tray[id])) return; // chỉ đếm vật mới lấy từ khay ra
    const lab = parts[id].name || LABEL[parts[id].kind];
    if (lab) count[lab] = (count[lab] || 0) + 1;
  });
  const list = Object.entries(count).map(([l, n]) => (n > 1 ? `${n} ${l}` : l));
  return TOOL_NAME[st.tool] ? [...list, TOOL_NAME[st.tool]] : list;
}
const note = (cls, icon, label, text) =>
  `<div class="g3d-note g3d-note--${cls}"><i class="${icon}" aria-hidden="true"></i><div><b>${label}</b>${esc(text)}</div></div>`;

// Nội dung bước 0 và bước cuối được dựng tự động
const cleanLines = Object.keys(tag.m).map((k) => C.CLEAN[k]).filter(Boolean);
ALL[0] = {
  kind: 'clean', title: 'Chuẩn bị & làm sạch', text: 'Rửa sạch, lau khô vật liệu trước khi làm nhé.',
  need: [...Object.entries(tag.m).map(([k, n]) => `${n} ${(AI4G.MATERIAL_MAP?.[k] || k).toLowerCase()}`), ...tag.tools.map((t) => C.TOOLS[t])],
  list: cleanLines, steam: ['S'], why: 'Vật liệu sạch không có mùi, không có kiến, keo cũng bám chắc hơn.',
};
ALL[ALL.length - 1] = {
  kind: 'done', title: 'Hoàn thành!', text: G.done || 'Tuyệt vời! Chụp ảnh khoe bạn bè trong Cộng đồng nhé.',
  steam: [...tag.steam], why: tag.idea + (G.why ? '. ' + G.why : '.'), ask: G.ask,
};

const progress = $('progress');
ALL.forEach((s, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.setAttribute('role', 'tab');
  b.setAttribute('aria-label', `Bước ${i}: ${s.title || s.t}`);
  b.addEventListener('click', () => goTo(i));
  progress.append(b);
});
const title = (s) => s.title || s.t;
const text = (s) => s.text || s.x || '';

function renderPanel() {
  const s = ALL[cur];
  $('stepNo').textContent = cur === 0 ? 'Bước 0' : s.kind === 'done' ? 'Xong' : `Bước ${cur} / ${steps.length}`;
  $('stepTitle').textContent = title(s);
  $('stepText').textContent = text(s);
  $('cover').hidden = !(cur === 0 || s.kind === 'done') || !$('cover').src;
  const need = cur === 0 ? s.need : s.kind === 'done' ? [] : needOf(s, cur);
  $('stepNeed').innerHTML = need.map((n) => `<span class="g3d-chip">${esc(n)}</span>`).join('');
  const risks = cur === 0 ? tag.risk.map((r) => C.RISKS[r]) : s.kind === 'done' ? [] : risksOf(s, cur);
  $('stepDo').innerHTML =
    (s.list ? `<ul class="g3d-clean">${s.list.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : '') +
    risks.map((r) => note('warn', r.icon, r.text, r.tip)).join('') +
    (s.tip ? note('tip', 'ri-lightbulb-flash-line', 'Mẹo', s.tip) : '');
  const steam = s.steam ? [...s.steam] : [];
  $('whySec').hidden = !s.why;
  $('steamTags').innerHTML = steam.map((k) => `<span class="g3d-tag g3d-tag--${k}">${k} · ${STEAM[k]}</span>`).join('');
  $('stepWhy').textContent = s.why || '';
  const ask = $('stepAsk');
  ask.hidden = !s.ask;
  ask.open = false;
  if (s.ask) { ask.querySelector('summary').textContent = s.ask[0]; ask.querySelector('p').textContent = s.ask[1]; }
  [...progress.children].forEach((b, i) => {
    b.setAttribute('aria-selected', i === cur);
    b.classList.toggle('is-done', i < cur);
  });
  $('prevBtn').disabled = cur === 0;
  $('nextBtn').hidden = s.kind === 'done';
  $('finishBtn').hidden = s.kind !== 'done';
}
$('prevBtn').addEventListener('click', () => goTo(cur - 1));
$('nextBtn').addEventListener('click', () => goTo(cur + 1));
$('replayBtn').addEventListener('click', () => goTo(cur));
document.addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea')) return;
  if (e.key === 'ArrowRight') goTo(cur + 1);
  if (e.key === 'ArrowLeft') goTo(cur - 1);
});

// Giọng đọc tiếng Việt
const voiceBtn = $('voiceBtn');
let voiceOn = false, viVoice = null;
function pickVoice() {
  const vs = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('vi'));
  viVoice = vs.find((v) => /natural|online|google/i.test(v.name)) || vs[0] || null;
  voiceBtn.disabled = !viVoice;
  voiceBtn.title = viVoice ? `Đọc hướng dẫn (${viVoice.name})` : 'Thiết bị này chưa có giọng đọc tiếng Việt.';
}
function speak() {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  if (!voiceOn || !viVoice) return;
  const s = ALL[cur];
  [title(s), text(s), ...(s.list || []), s.why && 'Vì sao? ' + s.why].filter(Boolean).forEach((part) => {
    const u = new SpeechSynthesisUtterance(part.replace(/AI4Green/g, 'Ây Ai Pho Grin'));
    u.voice = viVoice; u.lang = viVoice.lang; u.rate = 0.95;
    speechSynthesis.speak(u);
  });
}
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.addEventListener('voiceschanged', pickVoice); } else voiceBtn.hidden = true;
voiceBtn.addEventListener('click', () => {
  voiceOn = !voiceOn;
  voiceBtn.setAttribute('aria-pressed', voiceOn);
  voiceBtn.querySelector('i').className = voiceOn ? 'ri-volume-up-fill' : 'ri-volume-up-line';
  speak();
});

// Ảnh bìa (sản phẩm thật) lấy từ thư viện
fetch(`https://firestore.googleapis.com/v1/projects/${AI4G.config.firebase.projectId}/databases/(default)/documents/projects/${projectId}`)
  .then((r) => r.json()).then((d) => {
    const url = d.fields?.image_url?.stringValue || d.fields?.thumbnail?.stringValue;
    if (url && /^https:\/\//.test(url)) { $('cover').src = url; $('cover').alt = 'Ảnh sản phẩm ' + G.title; renderPanel(); }
  }).catch(() => {});

// Nút ♥ Lưu (thư viện cá nhân) + Flashcard ôn tập.
const saveBtn = $('saveBtn');
$('cardsLink').href = `the-on-tap.html?id=${encodeURIComponent(projectId)}`;
let user = null;
onAuthStateChanged(getAuth(initializeApp(AI4G.config.firebase)), async (u) => {
  user = u;
  await AI4G.loadMe(u);
  saveBtn.setAttribute('aria-pressed', String(AI4G.isSaved(projectId)));
});
saveBtn.addEventListener('click', async () => {
  saveBtn.disabled = true;
  const now = await AI4G.toggleSaved(user, projectId);
  if (now != null) saveBtn.setAttribute('aria-pressed', String(now));
  saveBtn.disabled = false;
});

// Tự kiểm tra dữ liệu: bước nào cũng có tiêu đề, vật nhắc tới phải tồn tại
console.assert(steps.every((s) => title(s)), 'Thiếu tiêu đề bước');
steps.forEach((s, i) => [...(s.p || []), ...Object.keys(s.set || {}), ...(s.focus || [])].forEach((pat) => console.assert(match(pat).length, `Bước ${i + 1}: không có vật "${pat}"`)));

resize();
const c0 = camFor(0);
camera.position.copy(c0.p); controls.target.copy(c0.t);
goTo(0);
requestAnimationFrame(frame);
$('loading').hidden = true;
window.__k3d = { goTo, parts, STATES, ALL, movers, shot: () => { renderer.render(scene, camera); return renderer.domElement.toDataURL("image/jpeg", 0.7); } }; // để kiểm thử
