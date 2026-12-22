/**
 * Sinh toàn bộ hình Greenie (SVG) cho website từ CÙNG MỘT bộ vẽ
 * frontend/assets/js/core/mascot.js — để mascot trên web và trong cửa hàng
 * luôn đồng nhất một hệ thiết kế.
 *
 *   node scripts/build-mascots.js
 *
 * Kết quả: frontend/assets/images/mascot/*.svg và frontend/assets/images/steps/*.svg
 */
const fs = require("fs");
const path = require("path");
const M = require("../frontend/assets/js/core/mascot.js");

const ROOT = path.join(__dirname, "..", "frontend", "assets", "images");
const INK = "#2E3B12";
const S = `stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"`;

/** Nhúng Greenie vào một khung lớn hơn để vẽ thêm đạo cụ xung quanh. */
function scene({ look = {}, pose = "idle", w = 240, h = 290, gx = 0, gy = 0, gs = 1, flip = false, back = "", front = "", title = "Greenie" }) {
  const g = M.render(look, { pose, title })
    .replace(/<svg [^>]*>/, (tag) => tag
      .replace(/ width="[^"]*"/, ` width="${240 * gs}"`)
      .replace(/ height="[^"]*"/, ` height="${290 * gs}"`)
      .replace(/ role="img" aria-label="[^"]*"/, "")
      .replace("<svg ", `<svg x="${flip ? 0 : gx}" y="${gy}" overflow="visible" `));
  const placed = flip ? `<g transform="translate(${gx + 240 * gs} 0) scale(-1 1)">${g}</g>` : g;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${title}">
<title>${title}</title>
${back}
${placed}
${front}
</svg>
`;
}

// ---------- đạo cụ ----------
const bottle = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">
  <rect x="-14" y="0" width="28" height="70" rx="10" fill="#7DD3FC" ${S}/>
  <rect x="-8" y="-14" width="16" height="16" rx="3" fill="#0284C7" ${S}/>
  <rect x="-14" y="24" width="28" height="18" fill="#ECFEFF" stroke="${INK}" stroke-width="3"/>
  <path d="M-6 33h12" stroke="#059669" stroke-width="3" stroke-linecap="round"/></g>`;
const phone = (x, y, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r})">
  <rect x="-15" y="-26" width="30" height="52" rx="6" fill="#1E293B" ${S}/>
  <rect x="-10" y="-19" width="20" height="34" rx="2" fill="#A7F3D0"/>
  <circle cx="0" cy="-3" r="6" fill="none" stroke="#059669" stroke-width="2.5"/>
  <circle cx="0" cy="20" r="2.5" fill="#94A3B8"/></g>`;
const bulb = (x, y) => `<g transform="translate(${x} ${y})">
  <path d="M0 -42v-10M-30 -30l-7 -7M30 -30l7 -7M-40 0h-10M40 0h10" stroke="#F59E0B" stroke-width="4" stroke-linecap="round"/>
  <path d="M-20 0a20 20 0 1 1 40 0c0 9-7 13-9 22h-22c-2-9-9-13-9-22z" fill="#FDE68A" ${S}/>
  <rect x="-10" y="22" width="20" height="10" rx="3" fill="#94A3B8" ${S}/></g>`;
const paper = (x, y, r = 0, check = false) => `<g transform="translate(${x} ${y}) rotate(${r})">
  <rect x="-26" y="-34" width="52" height="68" rx="5" fill="#FFFFFF" ${S}/>
  ${check
    ? `<rect x="-14" y="-14" width="28" height="28" rx="5" fill="#D1FAE5" stroke="#059669" stroke-width="3"/><path d="M-8 0l6 6 11-12" fill="none" stroke="#059669" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`
    : `<path d="M-16 -20h32M-16 -8h32M-16 4h24M-16 16h28" stroke="#94A3B8" stroke-width="3" stroke-linecap="round"/>`}
</g>`;
const tablet = (x, y, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r})">
  <rect x="-34" y="-26" width="68" height="52" rx="7" fill="#334155" ${S}/>
  <rect x="-27" y="-19" width="54" height="38" rx="3" fill="#F8FAFC"/>
  <rect x="-20" y="2" width="8" height="12" fill="#10B981"/><rect x="-6" y="-6" width="8" height="20" fill="#059669"/><rect x="8" y="-12" width="8" height="26" fill="#047857"/></g>`;
const board = (x, y) => `<g transform="translate(${x} ${y})">
  <rect x="0" y="0" width="120" height="86" rx="6" fill="#065F46" ${S}/>
  <path d="M38 44l14 14 30-30" fill="none" stroke="#F8FAFC" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M30 86l-8 40M90 86l8 40" ${S}/></g>`;
const book = (x, y) => `<g transform="translate(${x} ${y})">
  <path d="M0 0q30-10 50 4q20-14 50-4v30q-30-10-50 4q-20-14-50-4z" fill="#FEF3C7" ${S}/>
  <path d="M50 4v30" ${S}/></g>`;
const straws = (x, y) => `<g transform="translate(${x} ${y})">
  <path d="M0 0l40 -18" stroke="#F87171" stroke-width="6" stroke-linecap="round"/>
  <path d="M10 14l44 6" stroke="#60A5FA" stroke-width="6" stroke-linecap="round"/>
  <path d="M0 0l40 -18M10 14l44 6" stroke="#FFFFFF" stroke-width="2" stroke-dasharray="4 6"/></g>`;
const sparkle = (x, y, r = 8, c = "#FBBF24") =>
  `<path d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}z" fill="${c}"/>`;
const magnifier = (x, y) => `<g transform="translate(${x} ${y})">
  <path d="M18 18l26 26" stroke="#8D6E63" stroke-width="9" stroke-linecap="round"/>
  <circle cx="0" cy="0" r="28" fill="#E0F2FE" fill-opacity="0.75" ${S}/>
  <text x="0" y="8" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="22" fill="#0369A1">AI</text></g>`;
const ground = (cx, cy, rx) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="10" fill="#D1FAE5"/>`;

const FILES = {
  // ---- nhân vật đơn ----
  "mascot/greenie.svg":         scene({ title: "Greenie" }),
  "mascot/greenie-wave.svg":    scene({ pose: "wave", look: { expression: "wink" }, title: "Greenie vẫy tay" }),
  "mascot/greenie-cheer.svg":   scene({ pose: "cheer", look: { expression: "starry" }, title: "Greenie ăn mừng" }),
  "mascot/greenie-think.svg":   scene({ pose: "think", look: { expression: "surprised" }, title: "Greenie suy nghĩ" }),
  "mascot/greenie-point.svg":   scene({ pose: "point", look: { expression: "happy" }, title: "Greenie chỉ dẫn" }),
  "mascot/greenie-loading.svg": scene({ look: { expression: "happy" }, title: "Greenie đang tải" }),
  "mascot/greenie-error.svg":   scene({ pose: "think", look: { expression: "dizzy" }, title: "Greenie bối rối" }),
  "mascot/greenie-empty.svg":   scene({ look: { expression: "sleepy" }, title: "Greenie đang ngủ" }),
  "mascot/greenie-hero.svg": scene({
    w: 340, h: 300, gx: 70, gy: 4, pose: "wave", look: { expression: "laugh" }, title: "Greenie chào bạn",
    back: ground(170, 270, 130) + sparkle(40, 60, 12) + sparkle(300, 40, 9, "#34D399") + sparkle(312, 140, 7),
    front: bottle(44, 182, 1.1),
  }),
  // ---- minh hoạ các bước ----
  "steps/student-upload.svg": scene({
    w: 300, h: 290, gx: 20, gy: 0, pose: "point", look: { expression: "wink" }, title: "Chụp ảnh vật liệu",
    back: ground(150, 262, 110), front: phone(258, 116, 12) + bottle(40, 190, 0.8),
  }),
  "steps/ai-analyze.svg": scene({
    w: 300, h: 290, gx: 50, gy: 0, pose: "think", look: { expression: "starry" }, title: "AI phân tích vật liệu",
    back: ground(170, 262, 110) + sparkle(30, 40, 9) + sparkle(270, 60, 7, "#34D399"), front: magnifier(64, 150),
  }),
  "steps/ai-suggest-product.svg": scene({
    w: 300, h: 300, gx: 30, gy: 10, pose: "cheer", look: { expression: "starry" }, title: "AI gợi ý sản phẩm",
    back: ground(150, 272, 110), front: bulb(250, 70),
  }),
  "steps/student-follow-guide.svg": scene({
    w: 300, h: 290, gx: 40, gy: 0, look: { expression: "happy" }, title: "Làm theo hướng dẫn",
    back: ground(150, 262, 120) + straws(10, 236), front: paper(70, 170, -10) + bottle(262, 180, 0.9),
  }),
  "steps/teacher-choose-grade.svg": scene({
    w: 300, h: 290, gx: 50, gy: 0, look: { expression: "happy", eyewear: "round" }, title: "Chọn khối lớp",
    back: ground(170, 262, 110), front: tablet(86, 168, -8),
  }),
  "steps/ai-create-lesson.svg": scene({
    w: 330, h: 290, gx: 100, gy: 0, pose: "point", flip: true, look: { expression: "happy" }, title: "AI soạn giáo án",
    back: ground(190, 262, 130) + board(6, 40), front: book(20, 230),
  }),
  "steps/teacher-download-lesson.svg": scene({
    w: 300, h: 290, gx: 60, gy: 0, look: { expression: "laugh" }, title: "Tải giáo án",
    back: ground(170, 262, 110) + sparkle(270, 50, 10), front: paper(92, 172, -8, true),
  }),
  "coin.svg": M.coin(64).replace(' aria-hidden="true"', ""),
};
for (const code of Object.keys(M.AVATARS)) FILES[`avatars/${code.toLowerCase()}.svg`] = M.avatar(code, { size: 240 });

for (const [rel, svg] of Object.entries(FILES)) {
  const out = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, svg);
  console.log("✓", rel, (svg.length / 1024).toFixed(1) + " KB");
}
