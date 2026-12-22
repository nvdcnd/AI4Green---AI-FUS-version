/**
 * AI4Green – gợi ý dự án từ vật liệu đang có.
 *
 * Điểm = 80% "độ hợp vật liệu" + 20% "sở thích đã học".
 *   Độ hợp: đủ số lượng từng vật liệu (60%), dùng được bao nhiêu vật liệu em có (25%), độ dễ (15%).
 *   Sở thích: Thompson sampling. Mỗi nhãn (STEAM, mục đích, lĩnh vực, độ khó) có phân phối Beta(a, b).
 *   Mở dự án → a+1 ở các nhãn của nó; hoàn thành → a+2; dự án xếp trên mà bị bỏ qua → b+0.5.
 *   Mỗi lần xếp hạng rút ngẫu nhiên θ ~ Beta(a, b) nên vẫn thỉnh thoảng thử nhãn ít được chọn.
 * Dữ liệu sở thích chỉ nằm trong trình duyệt (localStorage).
 */
(function (root) {
  "use strict";
  const AI4G = (root.AI4G = root.AI4G || {});
  const KEY = "ai4g_taste";
  const CAP = 40; // a+b vượt mức này thì thu nhỏ lại để sở thích mới vẫn đổi được thứ hạng
  const EASE = { "Dễ": 1, "Trung bình": 0.6, "Khó": 0.3 };

  function features(p) {
    const tag = p.tag || {};
    return [
      ...(tag.steam || "").split("").map((c) => "s:" + c),
      tag.goal && "g:" + tag.goal,
      p.field && "f:" + p.field,
      p.difficulty && "d:" + p.difficulty,
    ].filter(Boolean);
  }

  // --- Beta qua hai biến Gamma (Marsaglia–Tsang, shape >= 1 vì a, b bắt đầu từ 1) ---
  function gauss(rand) {
    let u = 0; while (u === 0) u = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
  }
  function gamma(k, rand) {
    const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
    for (;;) {
      let x, v;
      do { x = gauss(rand); v = 1 + c * x; } while (v <= 0);
      v = v * v * v;
      const u = rand();
      if (Math.log(u) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
    }
  }
  const beta = (a, b, rand) => { const x = gamma(a, rand); return x / (x + gamma(b, rand)); };

  function load(store) {
    try {
      const parsed = JSON.parse(store.getItem(KEY));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
      return Object.fromEntries(Object.entries(parsed).filter(([, pair]) =>
        Array.isArray(pair) && pair.length === 2 && pair.every(value => Number.isFinite(value) && value >= 1 && value <= CAP)));
    } catch (_) {
      return {};
    }
  }

  function makeTaste(store, rand) {
    let t = load(store);
    const save = () => { try { store.setItem(KEY, JSON.stringify(t)); } catch (_) { /* hết chỗ: bỏ qua */ } };
    const bump = (f, da, db) => {
      const [a, b] = t[f] || [1, 1];
      let na = a + da, nb = b + db;
      if (na + nb > CAP) { const k = CAP / (na + nb); na = Math.max(1, na * k); nb = Math.max(1, nb * k); }
      t[f] = [na, nb];
    };
    return {
      // Một lần rút cho mỗi nhãn trong lượt xếp hạng này
      draw() {
        const cache = {};
        return (p) => {
          const fs = features(p);
          if (!fs.length) return 0.5;
          return fs.reduce((s, f) => {
            if (!(f in cache)) { const [a, b] = t[f] || [1, 1]; cache[f] = beta(a, b, rand); }
            return s + cache[f];
          }, 0) / fs.length;
        };
      },
      open(p, skipped) {
        features(p).forEach((f) => bump(f, 1, 0));
        (skipped || []).forEach((q) => features(q).forEach((f) => bump(f, 0, 0.5)));
        save();
      },
      done(p) { features(p).forEach((f) => bump(f, 2, 0)); save(); },
      reset() { t = {}; save(); },
      raw: () => t,
    };
  }

  // have: { key: số lượng } ; p.materials: { key: số lượng cần }
  function fit(p, have) {
    const need = p.materials || {};
    const keys = Object.keys(need);
    const mine = Object.keys(have).filter((k) => have[k] > 0);
    if (!keys.length) return null;
    let cover = 0;
    const missing = [];
    keys.forEach((k) => {
      const h = have[k] || 0, n = Math.max(1, need[k] || 1);
      cover += Math.min(h / n, 1);
      if (h < n) missing.push({ key: k, need: n - h, none: h === 0 });
    });
    const used = mine.filter((k) => keys.includes(k)).length;
    if (!used) return null;
    const score = 100 * (0.6 * cover / keys.length + 0.25 * used / Math.max(mine.length, 1) + 0.15 * (EASE[p.difficulty] ?? 0.6));
    return { fit: Math.round(score), cover: Math.round(100 * cover / keys.length), missing, used, enough: missing.length === 0 };
  }

  // Lọc cứng trước, rồi xếp theo điểm. Dự án đủ vật liệu luôn đứng trước.
  function rank(projects, have, opts = {}, taste) {
    const pick = taste ? taste.draw() : () => 0.5;
    const f = opts.filters || {};
    const SELF_UNSAFE = ["hot", "sharp", "blade"];
    return projects
      .filter((p) => {
        const tag = p.tag || {};
        const mins = p.timeMinutes || 30;
        const age = Number(f.age) || 0;
        return (!f.difficulty || p.difficulty === f.difficulty)
          && (!f.steam || (tag.steam || "").includes(f.steam))
          && (!f.goal || tag.goal === f.goal)
          && (!age || !tag.age || (age >= tag.age[0] - 1 && age <= tag.age[1]))
          && (!f.time || (f.time === "quick" ? mins <= 20 : f.time === "medium" ? mins > 20 && mins <= 45 : mins > 45))
          && (!f.selfSafe || !(tag.risk || []).some((r) => SELF_UNSAFE.includes(r)));
      })
      .map((p) => {
        const m = fit(p, have);
        return m && { ...p, ...m, taste: pick(p), score: 0.8 * m.fit + 20 * pick(p) };
      })
      .filter(Boolean)
      .sort((a, b) => (b.enough - a.enough) || (b.score - a.score));
  }

  AI4G.recommend = { rank, fit, features, makeTaste, beta };
  try { AI4G.taste = root.localStorage ? makeTaste(root.localStorage, Math.random) : null; }
  catch (_) { AI4G.taste = null; }
})(typeof window !== "undefined" ? window : globalThis);
