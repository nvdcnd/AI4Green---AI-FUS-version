/**
 * Greenie mascot builder (SVG, nhiều lớp).
 *
 * Greenie được vẽ hoàn toàn bằng SVG nên có thể ghép tự do:
 *   skin (màu thân) + expression (biểu cảm) + eyewear (kính) + hat (mũ) + accessory (phụ kiện)
 *
 * Cách dùng:
 *   element.innerHTML = AI4G.Mascot.render({ skin: "mint", expression: "wink", hat: "crown" });
 *
 * Danh sách vật phẩm (tên, giá, độ hiếm) do backend quản lý: backend/ai4green/domain/economy.py
 * File này chỉ biết cách VẼ từng id. Thêm vật phẩm mới = thêm hàm vẽ ở đây + khai báo giá ở backend.
 */
(function (root) {
  "use strict";

  const INK = "#2E3B12"; // màu nét viền giống mascot gốc
  const STROKE = `stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"`;

  // Toạ độ chuẩn (viewBox 0 0 240 260)
  const C = { x: 120, y: 118 };      // tâm thân
  const EYE_L = { x: 96, y: 106 };
  const EYE_R = { x: 144, y: 106 };
  const MOUTH = { x: 120, y: 142 };
  // Vị trí tay thay đổi theo tư thế (pose); render() gán lại trước khi vẽ.
  const HAND_L = { x: 36, y: 182 };
  const HAND_R = { x: 204, y: 164 };

  // ---------------------------------------------------------------------------
  // POSES: tư thế tay (không phải vật phẩm, không lưu vào hồ sơ)
  //   l/r  = vị trí bàn tay, lc/rc = điểm điều khiển đường cong cánh tay
  // ---------------------------------------------------------------------------
  const POSES = {
    idle:  { l: [36, 182],  lc: [22, 150],  r: [204, 164], rc: [214, 140] },
    wave:  { l: [36, 182],  lc: [22, 150],  r: [218, 66],  rc: [226, 116] },
    cheer: { l: [22, 68],   lc: [14, 116],  r: [218, 66],  rc: [226, 116] },
    think: { l: [36, 182],  lc: [22, 150],  r: [160, 166], rc: [214, 176] },
    point: { l: [36, 182],  lc: [22, 150],  r: [224, 110], rc: [212, 118] },
  };
  let ARM_LC = POSES.idle.lc;
  let ARM_RC = POSES.idle.rc;
  function applyPose(name) {
    const p = POSES[name] || POSES.idle;
    HAND_L.x = p.l[0]; HAND_L.y = p.l[1];
    HAND_R.x = p.r[0]; HAND_R.y = p.r[1];
    ARM_LC = p.lc; ARM_RC = p.rc;
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------
  function scallopPath(cx, cy, r, bumps, depth) {
    let d = "";
    for (let i = 0; i <= bumps; i++) {
      const a = (i / bumps) * Math.PI * 2 - Math.PI / 2;
      const x = cx + r * Math.cos(a);
      const y = cy + r * Math.sin(a);
      if (i === 0) {
        d += `M${x.toFixed(1)} ${y.toFixed(1)}`;
        continue;
      }
      const am = ((i - 0.5) / bumps) * Math.PI * 2 - Math.PI / 2;
      const qx = cx + (r + depth) * Math.cos(am);
      const qy = cy + (r + depth) * Math.sin(am);
      d += ` Q${qx.toFixed(1)} ${qy.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    return d + "Z";
  }

  function star(cx, cy, rOut, rIn, fill) {
    let pts = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? rOut : rIn;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
    }
    return `<polygon points="${pts.join(" ")}" fill="${fill}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`;
  }

  function heart(cx, cy, s, fill, sw = 3) {
    // trái tim rộng ~2s, cao ~1.8s
    return `<path d="M${cx} ${cy + s * 0.9}
      C${cx - s * 1.4} ${cy - s * 0.1} ${cx - s * 0.9} ${cy - s * 1.2} ${cx} ${cy - s * 0.45}
      C${cx + s * 0.9} ${cy - s * 1.2} ${cx + s * 1.4} ${cy - s * 0.1} ${cx} ${cy + s * 0.9}Z"
      fill="${fill}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  }

  // ---------------------------------------------------------------------------
  // SKINS: màu thân
  // ---------------------------------------------------------------------------
  const SKINS = {
    classic: { body: "#6E9A34", inner: "#648C2E" },
    mint:    { body: "#7FD1AE", inner: "#6CC09D" },
    sunset:  { body: "#F2A541", inner: "#E68F33" },
    ocean:   { body: "#4FA3D9", inner: "#3F90C6" },
    sakura:  { body: "#F4A7C0", inner: "#EA90AD" },
    galaxy:  { body: "#4B3F8F", inner: "#3E3379", stars: true },
    gold:    { body: "#E9C349", inner: "#D9AE2F", shine: true },
  };

  function drawBody(skinId) {
    const s = SKINS[skinId] || SKINS.classic;
    let extra = "";
    if (s.stars) {
      const dots = [[78, 70], [160, 64], [176, 132], [70, 150], [128, 182], [104, 58], [150, 170]];
      extra += dots.map(([x, y], i) =>
        i % 3 === 0 ? star(x, y, 5, 2.2, "#FFF6B0").replace('stroke-width="3"', 'stroke-width="0"')
                    : `<circle cx="${x}" cy="${y}" r="2" fill="#FFFFFF" opacity="0.9"/>`).join("");
    }
    if (s.shine) {
      extra += `<path d="M70 92 Q78 62 104 50" fill="none" stroke="#FFF7D1" stroke-width="7" stroke-linecap="round" opacity="0.85"/>`;
      extra += star(176, 70, 8, 3.5, "#FFFBE6").replace('stroke-width="3"', 'stroke-width="0"');
    }
    return `
      <path d="${scallopPath(C.x, C.y, 80, 20, 8)}" fill="${s.body}" ${STROKE}/>
      <circle cx="${C.x}" cy="${C.y}" r="66" fill="${s.inner}" opacity="0.55"/>
      ${extra}`;
  }

  function drawLimbs() {
    return `
      <!-- chân -->
      <path d="M104 196 Q100 218 96 236" fill="none" ${STROKE}/>
      <path d="M136 196 Q140 218 146 236" fill="none" ${STROKE}/>
      <ellipse cx="88" cy="240" rx="15" ry="7" fill="${INK}"/>
      <ellipse cx="154" cy="240" rx="15" ry="7" fill="${INK}"/>
      <!-- tay -->
      <path d="M46 132 Q${ARM_LC[0]} ${ARM_LC[1]} ${HAND_L.x} ${HAND_L.y + (HAND_L.y > 132 ? -8 : 8)}" fill="none" ${STROKE}/>
      <path d="M194 132 Q${ARM_RC[0]} ${ARM_RC[1]} ${HAND_R.x + (HAND_R.x < 194 ? 8 : 0)} ${HAND_R.y + (HAND_R.y > 132 ? -8 : 8)}" fill="none" ${STROKE}/>`;
  }

  function drawHands(skinId) {
    const s = SKINS[skinId] || SKINS.classic;
    return `
      <circle cx="${HAND_L.x}" cy="${HAND_L.y}" r="11" fill="${s.body}" ${STROKE}/>
      <circle cx="${HAND_R.x}" cy="${HAND_R.y}" r="11" fill="${s.body}" ${STROKE}/>`;
  }

  // ---------------------------------------------------------------------------
  // EXPRESSIONS: mắt + miệng
  // ---------------------------------------------------------------------------
  const dotEye = (p) => `<ellipse cx="${p.x}" cy="${p.y + 1}" rx="8" ry="10" fill="${INK}"/>
    <circle cx="${p.x + 3}" cy="${p.y - 3}" r="3.2" fill="#fff"/>
    <circle cx="${p.x - 3}" cy="${p.y + 5}" r="1.6" fill="#fff" opacity="0.85"/>`;
  const happyArc = (p) => `<path d="M${p.x - 9} ${p.y + 3} Q${p.x} ${p.y - 10} ${p.x + 9} ${p.y + 3}" fill="none" ${STROKE}/>`;
  const closedArc = (p) => `<path d="M${p.x - 9} ${p.y - 1} Q${p.x} ${p.y + 9} ${p.x + 9} ${p.y - 1}" fill="none" ${STROKE}/>`;
  const openSmile = `<path d="M${MOUTH.x - 18} ${MOUTH.y - 5} Q${MOUTH.x} ${MOUTH.y - 9} ${MOUTH.x + 18} ${MOUTH.y - 5} Q${MOUTH.x + 16} ${MOUTH.y + 20} ${MOUTH.x} ${MOUTH.y + 21} Q${MOUTH.x - 16} ${MOUTH.y + 20} ${MOUTH.x - 18} ${MOUTH.y - 5}Z" fill="${INK}"/>
    <path d="M${MOUTH.x - 10} ${MOUTH.y + 13} Q${MOUTH.x} ${MOUTH.y + 4} ${MOUTH.x + 10} ${MOUTH.y + 13} Q${MOUTH.x} ${MOUTH.y + 21} ${MOUTH.x - 10} ${MOUTH.y + 13}Z" fill="#E07A5F"/>`;
  const cuteSmile = `<path d="M${MOUTH.x - 11} ${MOUTH.y - 2} Q${MOUTH.x} ${MOUTH.y - 4} ${MOUTH.x + 11} ${MOUTH.y - 2} Q${MOUTH.x + 9} ${MOUTH.y + 13} ${MOUTH.x} ${MOUTH.y + 13} Q${MOUTH.x - 9} ${MOUTH.y + 13} ${MOUTH.x - 11} ${MOUTH.y - 2}Z" fill="${INK}"/>
    <path d="M${MOUTH.x - 6} ${MOUTH.y + 9} Q${MOUTH.x} ${MOUTH.y + 3} ${MOUTH.x + 6} ${MOUTH.y + 9} Q${MOUTH.x} ${MOUTH.y + 13} ${MOUTH.x - 6} ${MOUTH.y + 9}Z" fill="#F28B82"/>`;
  const blush = `<ellipse cx="78" cy="128" rx="9" ry="5" fill="#FF8FA3" opacity="0.55"/>
    <ellipse cx="162" cy="128" rx="9" ry="5" fill="#FF8FA3" opacity="0.55"/>`;

  const EXPRESSIONS = {
    happy: () => dotEye(EYE_L) + dotEye(EYE_R) + cuteSmile,
    wink: () => happyArc(EYE_L) + dotEye(EYE_R) + cuteSmile,
    starry: () => star(EYE_L.x, EYE_L.y, 12, 5, "#FFD23F") + star(EYE_R.x, EYE_R.y, 12, 5, "#FFD23F") +
      `<ellipse cx="${MOUTH.x}" cy="${MOUTH.y + 4}" rx="14" ry="12" fill="${INK}"/>
       <ellipse cx="${MOUTH.x}" cy="${MOUTH.y + 10}" rx="8" ry="5" fill="#E07A5F"/>`,
    love: () => heart(EYE_L.x, EYE_L.y, 10, "#FF4D6D") + heart(EYE_R.x, EYE_R.y, 10, "#FF4D6D") + openSmile + blush,
    cool: () => `<path d="M${EYE_L.x - 10} ${EYE_L.y} L${EYE_L.x + 10} ${EYE_L.y}" ${STROKE}/>
      <path d="M${EYE_R.x - 10} ${EYE_R.y} L${EYE_R.x + 10} ${EYE_R.y}" ${STROKE}/>
      <path d="M${MOUTH.x - 14} ${MOUTH.y + 4} Q${MOUTH.x + 4} ${MOUTH.y + 14} ${MOUTH.x + 16} ${MOUTH.y - 2}" fill="none" ${STROKE}/>`,
    surprised: () => `<circle cx="${EYE_L.x}" cy="${EYE_L.y}" r="10" fill="#fff" ${STROKE}/>
      <circle cx="${EYE_R.x}" cy="${EYE_R.y}" r="10" fill="#fff" ${STROKE}/>
      <circle cx="${EYE_L.x}" cy="${EYE_L.y}" r="4" fill="${INK}"/>
      <circle cx="${EYE_R.x}" cy="${EYE_R.y}" r="4" fill="${INK}"/>
      <ellipse cx="${MOUTH.x}" cy="${MOUTH.y + 6}" rx="8" ry="11" fill="${INK}"/>`,
    sleepy: () => closedArc(EYE_L) + closedArc(EYE_R) +
      `<ellipse cx="${MOUTH.x}" cy="${MOUTH.y + 6}" rx="6" ry="4" fill="${INK}"/>
       <text x="176" y="62" font-family="Arial, sans-serif" font-weight="900" font-size="22" fill="${INK}">z</text>
       <text x="192" y="44" font-family="Arial, sans-serif" font-weight="900" font-size="15" fill="${INK}">z</text>`,
    laugh: () => happyArc(EYE_L) + happyArc(EYE_R) +
      `<path d="M${MOUTH.x - 22} ${MOUTH.y - 6} L${MOUTH.x + 22} ${MOUTH.y - 6} Q${MOUTH.x + 18} ${MOUTH.y + 26} ${MOUTH.x} ${MOUTH.y + 26} Q${MOUTH.x - 18} ${MOUTH.y + 26} ${MOUTH.x - 22} ${MOUTH.y - 6}Z" fill="${INK}"/>
       <path d="M${MOUTH.x - 11} ${MOUTH.y + 15} Q${MOUTH.x} ${MOUTH.y + 6} ${MOUTH.x + 11} ${MOUTH.y + 15} Q${MOUTH.x} ${MOUTH.y + 24} ${MOUTH.x - 11} ${MOUTH.y + 15}Z" fill="#E07A5F"/>` + blush,
    dizzy: () => {
      const spiral = (p) => `<path d="M${p.x} ${p.y} m-2 0 a2 2 0 1 1 4 0 a5 5 0 1 1 -10 0 a8 8 0 1 1 16 0 a11 11 0 1 1 -22 0" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
      return spiral(EYE_L) + spiral(EYE_R) +
        `<path d="M${MOUTH.x - 16} ${MOUTH.y + 6} q4 -6 8 0 t8 0 t8 0 t8 0" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`;
    },
  };

  // ---------------------------------------------------------------------------
  // EYEWEAR: kính
  // ---------------------------------------------------------------------------
  const EYEWEAR = {
    none: () => "",
    round: () => `<g fill="rgba(255,255,255,0.12)" ${STROKE}>
        <circle cx="${EYE_L.x}" cy="${EYE_L.y}" r="21"/>
        <circle cx="${EYE_R.x}" cy="${EYE_R.y}" r="21"/>
      </g>
      <path d="M${EYE_L.x + 21} ${EYE_L.y} Q120 ${EYE_L.y - 7} ${EYE_R.x - 21} ${EYE_R.y}" fill="none" ${STROKE}/>
      <path d="M${EYE_L.x - 21} ${EYE_L.y} L44 ${EYE_L.y - 4}" ${STROKE}/>
      <path d="M${EYE_R.x + 21} ${EYE_R.y} L196 ${EYE_R.y - 4}" ${STROKE}/>`,
    sunglasses: () => `<path d="M70 94 L118 94 L114 116 Q94 126 76 116Z" fill="#1B1B1B" ${STROKE}/>
      <path d="M122 94 L170 94 L164 116 Q146 126 126 116Z" fill="#1B1B1B" ${STROKE}/>
      <path d="M118 97 L122 97" ${STROKE}/>
      <path d="M70 96 L46 92" ${STROKE}/><path d="M170 96 L194 92" ${STROKE}/>
      <path d="M80 100 L92 100" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity="0.7"/>
      <path d="M132 100 L144 100" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity="0.7"/>`,
    hearts: () => heart(EYE_L.x, EYE_L.y + 2, 19, "rgba(255,77,109,0.75)", 5) +
      heart(EYE_R.x, EYE_R.y + 2, 19, "rgba(255,77,109,0.75)", 5) +
      `<path d="M${EYE_L.x + 18} ${EYE_L.y - 4} L${EYE_R.x - 18} ${EYE_R.y - 4}" ${STROKE}/>`,
    monocle: () => `<circle cx="${EYE_R.x}" cy="${EYE_R.y}" r="20" fill="rgba(200,230,255,0.3)" stroke="#C9A227" stroke-width="5"/>
      <path d="M${EYE_R.x + 14} ${EYE_R.y + 14} Q180 160 168 196" fill="none" stroke="#C9A227" stroke-width="3" stroke-dasharray="2 4" stroke-linecap="round"/>`,
    visor: () => `<rect x="62" y="88" width="116" height="34" rx="16" fill="#38E1FF" opacity="0.9" ${STROKE}/>
      <path d="M74 100 L150 100" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity="0.8"/>
      <path d="M74 110 L118 110" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity="0.6"/>`,
  };

  // ---------------------------------------------------------------------------
  // HATS: mũ / đồ trên đầu
  // ---------------------------------------------------------------------------
  const HATS = {
    none: () => "",
    sprout: () => `<path d="M120 40 Q118 22 122 8" fill="none" ${STROKE}/>
      <path d="M121 14 Q100 0 90 16 Q106 24 121 14Z" fill="#8BC34A" ${STROKE}/>
      <path d="M122 12 Q142 -2 152 12 Q138 22 122 12Z" fill="#9CCC65" ${STROKE}/>`,
    party: () => `<path d="M92 46 L124 -6 L150 44Z" fill="#FF6B9A" ${STROKE}/>
      <path d="M102 30 L140 26 M110 16 L132 14" stroke="#FFD23F" stroke-width="6" stroke-linecap="round"/>
      <circle cx="124" cy="-8" r="8" fill="#FFD23F" ${STROKE}/>`,
    crown: () => `<path d="M84 46 L88 8 L104 26 L120 2 L136 26 L152 8 L156 46Z" fill="#FFC83D" ${STROKE}/>
      <circle cx="104" cy="36" r="5" fill="#E63946"/><circle cx="120" cy="34" r="6" fill="#3A86FF"/><circle cx="136" cy="36" r="5" fill="#2EC4B6"/>`,
    gradcap: () => `<path d="M78 34 L120 16 L162 34 L120 52Z" fill="#222" ${STROKE}/>
      <path d="M96 42 L96 54 Q120 64 144 54 L144 42" fill="#333" ${STROKE}/>
      <path d="M120 34 L160 40 L160 62" fill="none" stroke="#FFC83D" stroke-width="4" stroke-linecap="round"/>
      <circle cx="160" cy="66" r="5" fill="#FFC83D"/>`,
    beanie: () => `<path d="M68 56 Q72 6 120 4 Q168 6 172 56Z" fill="#E63946" ${STROKE}/>
      <rect x="62" y="46" width="116" height="18" rx="9" fill="#F1FAEE" ${STROKE}/>
      <circle cx="120" cy="2" r="11" fill="#F1FAEE" ${STROKE}/>`,
    strawhat: () => `<ellipse cx="120" cy="48" rx="82" ry="14" fill="#E9C46A" ${STROKE}/>
      <path d="M82 46 Q84 10 120 10 Q156 10 158 46Z" fill="#F4D58D" ${STROKE}/>
      <path d="M83 38 Q120 46 157 38" fill="none" stroke="#E63946" stroke-width="7"/>`,
    headphones: () => `<path d="M48 110 Q44 22 120 18 Q196 22 192 110" fill="none" stroke="#333" stroke-width="10" stroke-linecap="round"/>
      <rect x="32" y="92" width="26" height="42" rx="12" fill="#00B4D8" ${STROKE}/>
      <rect x="182" y="92" width="26" height="42" rx="12" fill="#00B4D8" ${STROKE}/>`,
    halo: () => `<ellipse cx="120" cy="18" rx="40" ry="10" fill="none" stroke="#FFD23F" stroke-width="7"/>
      <ellipse cx="120" cy="18" rx="40" ry="10" fill="none" stroke="#FFF3B0" stroke-width="2"/>`,
  };

  // ---------------------------------------------------------------------------
  // ACCESSORIES: phụ kiện (back = vẽ sau thân, front = vẽ trước thân)
  // ---------------------------------------------------------------------------
  const ACCESSORIES = {
    none: { back: () => "", front: () => "" },
    bowtie: {
      back: () => "",
      front: () => `<path d="M120 182 L96 170 L96 194Z" fill="#E63946" ${STROKE}/>
        <path d="M120 182 L144 170 L144 194Z" fill="#E63946" ${STROKE}/>
        <circle cx="120" cy="182" r="7" fill="#C1121F" ${STROKE}/>`,
    },
    scarf: {
      back: () => "",
      front: () => `<path d="M60 168 Q120 200 180 168 L184 184 Q120 216 56 184Z" fill="#457B9D" ${STROKE}/>
        <path d="M150 190 L162 232 L144 230 L138 194Z" fill="#457B9D" ${STROKE}/>
        <path d="M70 178 L170 178" stroke="#F1FAEE" stroke-width="4" stroke-dasharray="6 8" opacity="0.8"/>`,
    },
    cape: {
      back: () => `<path d="M66 126 Q46 190 44 226 Q120 240 196 226 Q194 190 174 126Z" fill="#9D4EDD" ${STROKE}/>`,
      front: () => `<circle cx="78" cy="160" r="7" fill="#FFC83D" ${STROKE}/><circle cx="162" cy="160" r="7" fill="#FFC83D" ${STROKE}/>`,
    },
    medal: {
      back: () => "",
      front: () => `<path d="M100 150 L112 186 M140 150 L128 186" stroke="#3A86FF" stroke-width="7" stroke-linecap="round"/>
        <circle cx="120" cy="196" r="14" fill="#FFC83D" ${STROKE}/>
        ${star(120, 196, 7, 3, "#FFF3B0").replace('stroke-width="3"', 'stroke-width="1.5"')}`,
    },
    flag: {
      back: () => "",
      front: () => `<path d="M${HAND_R.x} ${HAND_R.y + 12} L${HAND_R.x} ${HAND_R.y - 86}" stroke="#8D6E63" stroke-width="5" stroke-linecap="round"/>
        <path d="M${HAND_R.x} ${HAND_R.y - 86} L${HAND_R.x + 34} ${HAND_R.y - 74} L${HAND_R.x} ${HAND_R.y - 60}Z" fill="#43AA8B" ${STROKE}/>
        <text x="${HAND_R.x + 6}" y="${HAND_R.y - 67}" font-size="14" font-family="Arial, sans-serif" fill="#fff">♻</text>`,
    },
    leafwand: {
      back: () => "",
      front: () => `<path d="M${HAND_L.x} ${HAND_L.y} L${HAND_L.x - 10} ${HAND_L.y - 60}" stroke="#8D6E63" stroke-width="5" stroke-linecap="round"/>
        <path d="M${HAND_L.x - 10} ${HAND_L.y - 60} Q${HAND_L.x - 34} ${HAND_L.y - 84} ${HAND_L.x - 12} ${HAND_L.y - 98} Q${HAND_L.x + 8} ${HAND_L.y - 80} ${HAND_L.x - 10} ${HAND_L.y - 60}Z" fill="#8BC34A" ${STROKE}/>
        ${star(HAND_L.x + 8, HAND_L.y - 96, 6, 2.5, "#FFD23F").replace('stroke-width="3"', 'stroke-width="0"')}`,
    },
  };

  // Lớp nào ăn mặc định khi user chưa có gì
  const DEFAULT_LOOK = { skin: "classic", expression: "happy", eyewear: "round", hat: "none", accessory: "none" };

  /**
   * Trả về chuỗi <svg> của Greenie.
   * @param {object} look  {skin, expression, eyewear, hat, accessory}
   * @param {object} opts  {size, title, pose: idle|wave|cheer|think|point}
   */
  function render(look, opts) {
    const l = Object.assign({}, DEFAULT_LOOK, look || {});
    const o = Object.assign({ size: "100%", title: "Greenie", pose: "idle" }, opts || {});
    applyPose(o.pose);
    const acc = ACCESSORIES[l.accessory] || ACCESSORIES.none;
    const expr = EXPRESSIONS[l.expression] || EXPRESSIONS.happy;
    const eye = EYEWEAR[l.eyewear] || EYEWEAR.none;
    const hat = HATS[l.hat] || HATS.none;

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -30 240 290" width="${o.size}" height="${o.size}" role="img" aria-label="${o.title}">
      <ellipse cx="120" cy="244" rx="70" ry="8" fill="#000" opacity="0.08"/>
      ${acc.back()}
      ${drawLimbs()}
      ${drawBody(l.skin)}
      ${expr()}
      ${l.expression === "love" || l.expression === "laugh" ? "" : blush}
      ${eye()}
      ${acc.front()}
      ${drawHands(l.skin)}
      ${hat()}
    </svg>`;
    applyPose("idle");
    return svg;
  }

  // ---------------------------------------------------------------------------
  // AVATAR 16 tính cách: cùng bộ đồ với personality.py (backend), nền theo nhóm
  // ---------------------------------------------------------------------------
  const GROUP_BG = { NT: "#7c3aed", NF: "#059669", SJ: "#0284c7", SP: "#d97706" };
  const L = (skin, expression, eyewear, hat, accessory) => ({ skin, expression, eyewear, hat, accessory });
  const AVATARS = {
    INTJ: L("ocean", "cool", "monocle", "none", "none"),     INTP: L("mint", "surprised", "round", "headphones", "none"),
    ENTJ: L("classic", "cool", "sunglasses", "crown", "medal"), ENTP: L("sunset", "starry", "visor", "none", "none"),
    INFJ: L("mint", "happy", "round", "sprout", "none"),     INFP: L("sakura", "love", "hearts", "none", "none"),
    ENFJ: L("classic", "laugh", "round", "none", "flag"),    ENFP: L("sunset", "wink", "hearts", "party", "none"),
    ISTJ: L("classic", "happy", "round", "gradcap", "none"), ISFJ: L("mint", "happy", "round", "beanie", "scarf"),
    ESTJ: L("classic", "cool", "round", "none", "bowtie"),   ESFJ: L("sakura", "laugh", "round", "beanie", "none"),
    ISTP: L("ocean", "cool", "sunglasses", "none", "none"),  ISFP: L("mint", "wink", "none", "strawhat", "none"),
    ESTP: L("sunset", "laugh", "sunglasses", "strawhat", "none"), ESFP: L("sunset", "laugh", "hearts", "party", "none"),
  };
  const groupOf = (code) => code[1] === "N" ? (code[2] === "T" ? "NT" : "NF") : (code[3] === "J" ? "SJ" : "SP");

  /** Avatar tròn: Greenie mặc bộ đồ của kiểu tính cách (hoặc look truyền vào), nền màu nhóm. */
  function avatar(code, opts) {
    const o = Object.assign({ size: "100%", look: null }, opts || {});
    const c = AVATARS[code] ? code : null;
    const look = o.look || (c ? AVATARS[c] : DEFAULT_LOOK);
    const bg = c ? GROUP_BG[groupOf(c)] : "#10b981";
    const inner = render(look, { pose: "idle", title: c || "Greenie" })
      .replace(/<svg [^>]*>/, '<svg x="-12" y="-26" width="264" height="319" viewBox="0 -30 240 290" overflow="visible">');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="${o.size}" height="${o.size}" role="img" aria-label="Avatar ${c || "Greenie"}">
      <defs><clipPath id="av-${c || "g"}"><circle cx="120" cy="120" r="120"/></clipPath></defs>
      <circle cx="120" cy="120" r="120" fill="${bg}"/>
      <circle cx="120" cy="120" r="96" fill="#fff" opacity="0.18"/>
      <g clip-path="url(#av-${c || "g"})">${inner}</g>
    </svg>`;
  }

  /** Đồng Green Coin: mặt đồng xu là Greenie đeo kính. */
  function coin(size) {
    const face = scallopPath(32, 33, 15.5, 14, 3);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size || "1em"}" height="${size || "1em"}" aria-hidden="true">
      <circle cx="32" cy="34" r="29" fill="#B7791F"/>
      <circle cx="32" cy="31" r="29" fill="#F6C343" stroke="#B7791F" stroke-width="2"/>
      <circle cx="32" cy="31" r="23" fill="#FFD966" stroke="#E0A526" stroke-width="2" stroke-dasharray="3 3"/>
      <path d="${face}" fill="#6E9A34" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="26.5" cy="31" r="2.6" fill="${INK}"/><circle cx="37.5" cy="31" r="2.6" fill="${INK}"/>
      <circle cx="27.4" cy="30" r="0.9" fill="#fff"/><circle cx="38.4" cy="30" r="0.9" fill="#fff"/>
      <g fill="none" stroke="${INK}" stroke-width="1.6"><circle cx="26.5" cy="31" r="5.2"/><circle cx="37.5" cy="31" r="5.2"/><path d="M31.7 30.4h0.6"/></g>
      <path d="M28.5 37.5q3.5 3.2 7 0" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>
      <ellipse cx="23" cy="36" rx="2" ry="1.2" fill="#FF8FA3" opacity="0.7"/><ellipse cx="41" cy="36" rx="2" ry="1.2" fill="#FF8FA3" opacity="0.7"/>
      <path d="M14 22q6-10 16-12" fill="none" stroke="#FFF4C2" stroke-width="3" stroke-linecap="round"/>
    </svg>`;
  }

  /** Các id mà file này biết vẽ, theo từng slot (để đối chiếu với catalog backend). */
  const DRAWABLE = {
    skin: Object.keys(SKINS),
    expression: Object.keys(EXPRESSIONS),
    eyewear: Object.keys(EYEWEAR),
    hat: Object.keys(HATS),
    accessory: Object.keys(ACCESSORIES),
  };

  const api = { render, avatar, coin, AVATARS, DEFAULT_LOOK, DRAWABLE, POSES: Object.keys(POSES), SKINS };
  root.AI4G = root.AI4G || {};
  root.AI4G.Mascot = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
