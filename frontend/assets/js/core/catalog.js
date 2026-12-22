/**
 * AI4Green – nhãn của từng dự án trong thư viện (theo id Firestore). Không ghi vào Firestore.
 *
 *   m      số lượng vật liệu tái chế cần (mã chuẩn trong config.js)
 *   steam  chữ STEAM chính của dự án
 *   goal   mục đích: play (đồ chơi) | decor (trang trí) | use (đồ dùng) | sci (thí nghiệm) | fest (lễ Tết)
 *   age    tuổi phù hợp [từ, đến]
 *   tools  dụng cụ cần thêm
 *   risk   mối nguy (xem RISKS)
 *   idea   kiến thức khoa học đi kèm
 */
(function (root) {
  "use strict";

  const TOOLS = {
    scissors: "Kéo", hotglue: "Súng bắn keo", glue: "Keo dán / hồ", tape: "Băng dính", cutter: "Dao rọc giấy",
    skewer: "Que xiên", paint: "Màu vẽ", thread: "Dây chỉ / len", needle: "Kim chỉ", compass: "Compa", pen: "Bút", soil: "Đất + hạt giống",
  };

  // Mối nguy: chữ ngắn để trẻ đọc nhanh, kèm cách phòng tránh
  const RISKS = {
    hot:    { icon: "ri-fire-line",        text: "Súng keo nóng", tip: "Nhờ người lớn cầm súng keo. Không chạm vào đầu keo." },
    sharp:  { icon: "ri-knife-line",       text: "Mép cắt sắc",   tip: "Người lớn cắt lon, chai. Dán băng dính lên mép cắt." },
    blade:  { icon: "ri-scissors-cut-line", text: "Dao rọc giấy", tip: "Chỉ người lớn dùng dao. Cắt hướng ra xa tay." },
    point:  { icon: "ri-pushpin-line",     text: "Vật nhọn",      tip: "Cầm que xiên, kim, ghim cẩn thận. Cất ngay sau khi dùng." },
    bag:    { icon: "ri-shopping-bag-line", text: "Túi nilon",    tip: "Không trùm túi lên đầu, mặt. Cất xa em nhỏ." },
    small:  { icon: "ri-checkbox-blank-circle-line", text: "Vật nhỏ", tip: "Bi, hạt, nắp nhỏ: để xa trẻ dưới 3 tuổi." },
    height: { icon: "ri-arrow-up-line",    text: "Thả từ trên cao", tip: "Không trèo cao một mình. Có người lớn giữ ghế." },
    paint:  { icon: "ri-paint-brush-line", text: "Màu vẽ",        tip: "Lót giấy báo, rửa tay sau khi vẽ. Không đưa cọ lên miệng." },
  };

  // Luôn hiện đầu tiên: cách làm sạch từng loại vật liệu
  const CLEAN = {
    plastic_bottle: "Chai nhựa: tráng nước sạch, úp ngược cho khô.",
    aluminum_caps: "Nắp chai: rửa bằng nước xà phòng, lau khô.",
    paper_cups: "Cốc giấy: lau sạch cặn, phơi khô.",
    tongue_depressor: "Que gỗ: chỉ dùng que mới hoặc đã rửa sạch, để khô.",
    cardboard: "Bìa, hộp giấy: bỏ băng dính cũ, lau bụi. Bỏ tấm bị ướt, mốc.",
    straw: "Ống hút: rửa trong lòng ống, để ráo.",
    aluminum_can: "Lon: tráng sạch nước ngọt, để ráo để không bị kiến.",
    plastic_cup: "Cốc nhựa: rửa bằng nước xà phòng, lau khô.",
    milk_bottle: "Hộp sữa: cắt góc, tráng sạch sữa còn lại, phơi khô để không bị mùi.",
    plastic_bag: "Túi nilon: rửa sạch, phơi khô, bỏ túi rách.",
    paper_bag: "Túi giấy: phủi bụi, bỏ túi dính dầu mỡ.",
    combined_plastic: "Vỏ bim bim, mì gói: rửa sạch dầu, lau khô.",
    foil: "Giấy bạc: lau sạch dầu mỡ, vuốt phẳng.",
  };

  const P = {
    "1UhtTiUA5gpysg7PhiCy": { m: { milk_bottle: 1, aluminum_caps: 3 }, steam: "TA", goal: "play", age: [6, 9], tools: ["scissors", "hotglue", "paint"], risk: ["hot", "paint"], idea: "Tín hiệu giao thông, màu sắc" },
    "1dFiInljPpckAa35QQoT": { m: { combined_plastic: 1 }, steam: "A", goal: "decor", age: [6, 10], tools: ["scissors", "glue"], risk: [], idea: "Gấp, uốn vật liệu mỏng" },
    "6qzMcePvM9WspyP0zdAm": { m: { paper_cups: 4, plastic_bottle: 4, plastic_bag: 2 }, steam: "SE", goal: "sci", age: [9, 15], tools: ["scissors", "soil", "pen"], risk: ["bag", "point"], idea: "Hiện tượng mao dẫn" },
    "AIp250XbcRNTNwJrcoHW": { m: { cardboard: 1 }, steam: "SA", goal: "sci", age: [8, 13], tools: ["scissors", "tape", "hotglue", "skewer", "pen"], risk: ["hot", "point"], idea: "Ánh sáng truyền thẳng, bóng đổ" },
    "AVV5sbswg8qR69LR5o8f": { m: { cardboard: 2 }, steam: "EM", goal: "decor", age: [10, 15], tools: ["scissors", "hotglue", "skewer", "thread", "compass", "pen"], risk: ["hot", "point"], idea: "Chuyển động quay, hình tròn" },
    "BsbCN5qnq6qyr5ks7PG7": { m: { plastic_bag: 1, paper_cups: 1 }, steam: "SE", goal: "sci", age: [7, 12], tools: ["scissors", "tape", "thread"], risk: ["bag", "height"], idea: "Lực cản không khí" },
    "CjIi1zjHvQgsmgMBeT1a": { m: { combined_plastic: 5, cardboard: 1 }, steam: "SE", goal: "play", age: [9, 14], tools: ["scissors", "hotglue", "paint"], risk: ["hot", "paint"], idea: "Phản xạ nhiệt của bề mặt bạc" },
    "IR5Vw8Y6zI5JO1PmHgb4": { m: { tongue_depressor: 45, cardboard: 1 }, steam: "EA", goal: "decor", age: [8, 13], tools: ["hotglue", "glue"], risk: ["hot", "small"], idea: "Kết cấu xếp chồng chéo" },
    "JeKqwWZCKxG8lwoBdoVo": { m: { cardboard: 2, aluminum_caps: 6, plastic_bottle: 2 }, steam: "SEM", goal: "play", age: [8, 13], tools: ["scissors", "glue", "pen"], risk: ["small"], idea: "Trọng lực, mặt phẳng nghiêng" },
    "L5aN6PW2nV7Apr9unD67": { m: { cardboard: 1 }, steam: "AM", goal: "fest", age: [7, 12], tools: ["scissors", "tape", "pen"], risk: [], idea: "Hình học: gấp hình hộp" },
    "MKGXKgg4z6Xhezldxwaq": { m: { plastic_cup: 3 }, steam: "SA", goal: "decor", age: [7, 12], tools: ["scissors", "glue", "paint", "thread"], risk: ["sharp", "paint"], idea: "Âm thanh, gió" },
    "OwVsXoPtNKZD2hfYIsQs": { m: { combined_plastic: 25, plastic_bag: 3 }, steam: "A", goal: "use", age: [9, 15], tools: ["scissors", "tape"], risk: ["bag"], idea: "Tạo tấm vật liệu từ dải nhỏ" },
    "TjpMemFdqH32Slc6vxiy": { m: { plastic_bottle: 1, aluminum_can: 4, cardboard: 1 }, steam: "TE", goal: "play", age: [10, 15], tools: ["scissors", "hotglue", "skewer"], risk: ["sharp", "hot", "point"], idea: "Bánh xe và trục, ma sát" },
    "ZpfvvYPNsEbKiQnSTfOq": { m: { milk_bottle: 1, tongue_depressor: 24 }, steam: "SE", goal: "sci", age: [9, 14], tools: ["scissors", "tape", "thread"], risk: ["point"], idea: "Lực căng dây, tháp chữ A" },
    "ZzDzXIETqGb0zIAkaCJE": { m: { aluminum_can: 36, cardboard: 4 }, steam: "EM", goal: "use", age: [11, 15], tools: ["scissors", "hotglue"], risk: ["hot"], idea: "Chịu lực của khối trụ" },
    "fsf4FAGBKwSb4budH71S": { m: { paper_bag: 3, cardboard: 1 }, steam: "AM", goal: "fest", age: [7, 12], tools: ["scissors", "glue", "tape"], risk: [], idea: "Hình nón" },
    "gtYbxDUOnEYLlnipXbjJ": { m: { paper_bag: 2 }, steam: "SA", goal: "decor", age: [8, 13], tools: ["scissors", "glue", "pen", "thread"], risk: ["point"], idea: "Khí nóng bay lên" },
    "hf2OZufsJXtOKZrqC0qW": { m: { cardboard: 2 }, steam: "SE", goal: "play", age: [6, 11], tools: ["scissors", "tape"], risk: ["small"], idea: "Thế năng thành động năng" },
    "iMJgisaOBTDSWRCuLVDo": { m: { milk_bottle: 6, aluminum_caps: 12, tongue_depressor: 2 }, steam: "MA", goal: "decor", age: [7, 12], tools: ["glue", "skewer", "paint"], risk: ["point", "paint"], idea: "Đọc giờ, chia hình tròn 12 phần" },
    "okECfO9Ks8VSUPu4REZz": { m: { plastic_bottle: 2, paper_cups: 2, tongue_depressor: 5 }, steam: "SE", goal: "sci", age: [8, 13], tools: ["hotglue"], risk: ["hot"], idea: "Lực đẩy nước, sức gió" },
    "pW5skM9LnrhkMWu0yorh": { m: { cardboard: 1, paper_cups: 6 }, steam: "A", goal: "use", age: [6, 11], tools: ["scissors", "hotglue", "pen"], risk: ["hot"], idea: "Sắp xếp theo chiều cao" },
    "s3jTEpyD0sylVJAUSMkD": { m: { cardboard: 2, plastic_bag: 4 }, steam: "SA", goal: "fest", age: [9, 14], tools: ["cutter", "glue", "thread"], risk: ["blade", "bag"], idea: "Ánh sáng xuyên qua vật trong" },
    "teml44mkllytKnxdtSRW": { m: { paper_bag: 2, cardboard: 1 }, steam: "A", goal: "decor", age: [8, 13], tools: ["scissors", "glue", "skewer", "paint", "thread"], risk: ["point", "paint"], idea: "Hình xoắn lò xo" },
    "vdf1UNC8EySCPEE43g1T": { m: { combined_plastic: 15 }, steam: "AM", goal: "use", age: [11, 15], tools: ["scissors", "hotglue", "needle"], risk: ["hot", "point"], idea: "Đan nong mốt: quy luật lặp" },
    "xOcBn7Bpu605wupce9uV": { m: { cardboard: 1, plastic_bottle: 3 }, steam: "A", goal: "fest", age: [10, 15], tools: ["scissors", "hotglue", "tape", "paint"], risk: ["sharp", "hot", "paint"], idea: "Đối xứng của bông hoa" },
    "xeNbdnOvBGFi9RDw0Rxd": { m: { cardboard: 1, aluminum_caps: 5 }, steam: "M", goal: "sci", age: [12, 15], tools: ["skewer", "pen"], risk: ["point"], idea: "Vectơ cùng hướng, ngược hướng" },
  };

  const GOALS = { play: "Đồ chơi", decor: "Trang trí", use: "Đồ dùng", sci: "Khám phá", fest: "Lễ Tết" };
  const STEAM = { S: "Khoa học", T: "Công nghệ", E: "Kỹ thuật", A: "Nghệ thuật", M: "Toán" };

  root.AI4G = root.AI4G || {};
  root.AI4G.catalog = { projects: P, TOOLS, RISKS, CLEAN, GOALS, STEAM, get: (id) => P[id] || null };
})(typeof window !== "undefined" ? window : globalThis);
