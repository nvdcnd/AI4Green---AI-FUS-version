// Chạy: node tests/recommend.test.js
const assert = require("assert");
require("../assets/js/core/catalog.js");
require("../assets/js/core/recommend.js");
const { rank, fit, makeTaste, beta } = globalThis.AI4G.recommend;

// Bộ sinh số ngẫu nhiên cố định để kết quả lặp lại được
let s = 42; const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
const mem = () => { const d = {}; return { getItem: (k) => d[k] ?? null, setItem: (k, v) => { d[k] = v; } }; };

// 1. Beta(a,b) có trung bình ≈ a/(a+b)
let sum = 0; for (let i = 0; i < 4000; i++) sum += beta(6, 2, rand);
assert(Math.abs(sum / 4000 - 0.75) < 0.02, "Beta mean " + sum / 4000);

// 2. Độ hợp vật liệu tính theo số lượng
const car = { id: "car", difficulty: "Khó", materials: { plastic_bottle: 1, aluminum_can: 4 }, tag: { steam: "TE", goal: "play", risk: ["sharp"] } };
const lamp = { id: "lamp", difficulty: "Dễ", materials: { plastic_bottle: 2 }, tag: { steam: "A", goal: "decor", risk: [] } };
const box = { id: "box", difficulty: "Dễ", materials: { cardboard: 1 }, tag: { steam: "M", goal: "use", risk: [] } };
const f = fit(car, { plastic_bottle: 1, aluminum_can: 2 });
assert.strictEqual(f.cover, 75); assert.strictEqual(f.enough, false);
assert.deepStrictEqual(f.missing, [{ key: "aluminum_can", need: 2, none: false }]);
assert.strictEqual(fit(box, { plastic_bottle: 3 }), null, "không chung vật liệu thì không gợi ý");

// 3. Đủ vật liệu luôn đứng trước, lọc cứng hoạt động
const have = { plastic_bottle: 2, aluminum_can: 1 };
assert.deepStrictEqual(rank([car, lamp, box], have).map((p) => p.id), ["lamp", "car"]);
assert.deepStrictEqual(rank([car, lamp], have, { filters: { selfSafe: true } }).map((p) => p.id), ["lamp"]);
assert.deepStrictEqual(rank([car, lamp], have, { filters: { steam: "T" } }).map((p) => p.id), ["car"]);

// 4. Học sở thích: hay mở đồ chơi kỹ thuật → dự án loại đó lên trước khi độ hợp ngang nhau
const a = { id: "a", difficulty: "Dễ", materials: { straw: 1 }, tag: { steam: "A", goal: "decor" } };
const b = { id: "b", difficulty: "Dễ", materials: { straw: 1 }, tag: { steam: "E", goal: "play" } };
const taste = makeTaste(mem(), rand);
for (let i = 0; i < 10; i++) taste.open(b, [a]);
let bFirst = 0; for (let i = 0; i < 200; i++) bFirst += rank([a, b], { straw: 1 }, {}, taste)[0].id === "b";
assert(bFirst > 180, "b đứng đầu " + bFirst + "/200");
// Giới hạn a+b để sở thích còn đổi được
Object.values(taste.raw()).forEach(([x, y]) => assert(x + y <= 40.0001));

// 5. Nhãn của cả 26 dự án đầy đủ, dùng mã vật liệu hợp lệ
const { projects, CLEAN, RISKS, TOOLS } = globalThis.AI4G.catalog;
assert.strictEqual(Object.keys(projects).length, 26);
for (const [id, t] of Object.entries(projects)) {
  Object.keys(t.m).forEach((k) => assert(CLEAN[k], id + " vật liệu lạ " + k));
  t.risk.forEach((r) => assert(RISKS[r], id + " nguy lạ " + r));
  t.tools.forEach((x) => assert(TOOLS[x], id + " dụng cụ lạ " + x));
  if (t.tools.includes("hotglue")) assert(t.risk.includes("hot"), id + " có súng keo nhưng thiếu cảnh báo");
  assert(t.age[0] < t.age[1] && t.steam);
}
console.log("recommend: ALL OK");
