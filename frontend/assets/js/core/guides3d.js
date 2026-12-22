/**
 * AI4Green – kịch bản hướng dẫn 3D cho từng dự án thư viện (theo id Firestore). Dùng bởi pages/kit3d.js.
 *
 *   parts: [id, loại, tham số, vị trí cuối [x,y,z], góc cuối [độ], { hid: ẩn lúc đầu, n: tên vật liệu }]
 *          1 đơn vị = 10 cm. Vật chưa dùng nằm trên khay phía sau bàn.
 *   steps: { t: tiêu đề, x: lời dẫn ngắn, p: vật đặt vào vị trí cuối, set: { id|tiền tố*: {p,dp,r,s,c,o,k,g} },
 *            tool: scissors|glue|tape|brush|pencil|awl|needle|cutter|hand, steam, why, straight }
 *          o: hiện/ẩn · k: đã cắt · g: có nước/nảy mầm/bật đèn · c: màu tô · s: tỉ lệ
 *   Bước 0 (làm sạch) và bước "Hoàn thành" được thêm tự động.
 */
(function (root) {
  "use strict";

  const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const map = (ids, f) => Object.fromEntries(ids.map((id, i) => [id, f(i)]));
  const ids = (pre, n) => range(n, (i) => pre + i);
  const rad = Math.PI / 180;
  const COL = ["#ef4444", "#3b82f6", "#facc15", "#22c55e", "#ec4899", "#f97316", "#a855f7", "#14b8a6"];

  const G = {};

  // 1. ĐÈN GIAO THÔNG
  G["1UhtTiUA5gpysg7PhiCy"] = {
    title: "Đèn giao thông",
    parts: [
      ["milk", "milk", {}, [0, 0, 0]],
      ["cap0", "cap", { c: "#ef4444" }, [0, 1.15, 0.36], [90, 0, 0]],
      ["cap1", "cap", { c: "#facc15" }, [0, 0.75, 0.36], [90, 0, 0]],
      ["cap2", "cap", { c: "#22c55e" }, [0, 0.35, 0.36], [90, 0, 0]],
    ],
    steps: [
      { t: "Cắt bỏ đầu hộp", x: "Cắt phần đầu có nắp của hộp sữa.", p: ["milk"], set: { milk: { k: 1 } }, tool: "scissors", steam: "E", why: "Mặt trên phẳng giúp đèn đứng vững, dễ trang trí." },
      { t: "Tô màu đen", x: "Tô kín vỏ hộp màu đen. Chờ khô.", set: { milk: { c: "#1f2937" } }, tool: "brush", steam: "A", why: "Nền tối làm 3 màu đèn nổi bật, giống đèn thật." },
      { t: "Gắn 3 nắp chai", x: "Đỏ trên cùng, vàng ở giữa, xanh dưới cùng.", p: ["cap*"], tool: "glue", steam: "S", why: "Đỏ: dừng lại. Vàng: đi chậm. Xanh: được đi." },
    ],
    ask: ["Vì sao đèn đỏ luôn ở trên cùng?", "Để ai nhìn màu chưa rõ vẫn nhận ra theo vị trí, và xe ở xa cũng dễ thấy."],
  };

  // 2. CHIẾC NHẪN LẤP LÁNH
  G["1dFiInljPpckAa35QQoT"] = {
    title: "Chiếc nhẫn lấp lánh",
    parts: [
      ["wrap", "wrap", { c: "#e2e8f0" }, [-0.9, 0, 0]],
      ["ring", "torus", { r: 0.14, t: 0.035, c: "#e5e7eb" }, [0, 0.18, 0], [0, 0, 0], { hid: 1 }],
      ["gem", "ball", { r: 0.07, c: "#f1f5f9", glass: false }, [0, 0.34, 0], [0, 0, 0], { hid: 1 }],
    ],
    steps: [
      { t: "Cắt, gấp thân nhẫn", x: "Cắt 1 dải vỏ mì, gấp nhiều lần rồi cuộn tròn vừa ngón tay.", p: ["wrap"], set: { wrap: { s: [0.6, 1, 0.6] }, ring: { o: 1 } }, tool: "scissors", steam: "A", why: "Gấp nhiều lớp làm dải mỏng trở nên cứng, chắc." },
      { t: "Vo viên đá", x: "Vo phần vỏ thừa thành viên tròn nhỏ.", set: { wrap: { o: 0 }, gem: { o: 1, p: [0.6, 0, 0] } }, tool: "hand", steam: "S", why: "Mặt bạc phản chiếu ánh sáng nên viên tròn lấp lánh." },
      { t: "Gắn đá lên nhẫn", x: "Dán viên tròn lên thân nhẫn. Đeo thử nhé!", set: { gem: { p: [0, 0.34, 0] } }, tool: "glue", steam: "E" },
    ],
    ask: ["Vì sao mặt trong vỏ mì có màu bạc?", "Đó là lớp nhôm mỏng, chắn ánh sáng và hơi ẩm để mì không bị hỏng."],
  };

  // 3. VƯỜN ƯƠM TỰ ĐỘNG
  G["6qzMcePvM9WspyP0zdAm"] = {
    title: "Vườn ươm tự động",
    parts: [
      ["bag0", "nylon", { c: "#3b82f6" }, [-0.7, 0, 1.6]],
      ["bag1", "nylon", { c: "#f97316" }, [0.7, 0, 1.6]],
      ...range(4, (i) => ["bot" + i, "bottle", { water: true }, [-1.8 + i * 1.2, 0, -0.4]]),
      ...range(4, (i) => ["cup" + i, "cup", { soil: true, sprout: true }, [-1.8 + i * 1.2, 0, 0.5]]),
      ...range(4, (i) => ["wick" + i, "str", { a: ["bot" + i, [0, 1.9, 0]], b: ["cup" + i, [0, 0.72, 0]], c: "#2563eb", w: 0.03 }]),
    ],
    steps: [
      { t: "Làm dây bấc", x: "Cắt túi nilon thành dải 3–4 cm, xoắn chặt thành dây.", p: ["bag*"], set: { "bag*": { s: [0.45, 1, 0.45] } }, tool: "scissors", steam: "E", why: "Dây xoắn có nhiều khe nhỏ, nước sẽ len theo các khe đó." },
      { t: "Đổ nước, xếp cặp", x: "Đổ đầy nước vào 4 chai. Đặt mỗi chai cạnh 1 cốc đất.", p: ["bot*", "cup*"], set: { "bot*": { g: 1 } }, tool: "hand", steam: "S" },
      { t: "Nối dây bấc", x: "Nhét 1 đầu dây vào chai, đầu kia vùi vào đất.", p: ["wick*"], set: { "bag*": { o: 0 } }, tool: "hand", steam: "S", why: "Mao dẫn: nước tự leo theo khe hẹp, từ chỗ ướt sang chỗ khô." },
      { t: "Gieo hạt", x: "Gieo 2–3 hạt mỗi cốc, phủ đất mỏng, tưới nhẹ.", set: { "cup*": { g: 1 } }, tool: "hand", steam: "S", why: "Hạt cần nước, không khí và hơi ấm để nảy mầm." },
    ],
    ask: ["Nếu dây bấc còn khô, cây có được tưới không?", "Chưa. Hãy nhúng ướt dây trước để nước bắt đầu leo lên."],
  };

  // 4. RẠP CHIẾU SAO
  G["AIp250XbcRNTNwJrcoHW"] = {
    title: "Rạp chiếu sao",
    parts: [
      ["box", "box", { w: 2, h: 1.4, d: 1.4, cut: ["f", "b"] }, [0, 0, 0]],
      ["star", "star", { r: 0.35, ri: 0.15, d: 0.04 }, [0, 0.85, 0]],
      ["stick", "skewer", { l: 0.7 }, [0, 0.42, 0], [0, 0, 90]],
      ["screen", "sheet", { w: 1.9, d: 1.3, c: "#ffffff", o: 0.88, vertical: true, grow: "star" }, [0, 0.72, 0.71], [0, 0, 0], { n: "giấy A4" }],
      ["torch", "torch", {}, [0, 0.72, -1.5]],
    ],
    steps: [
      { t: "Khoét 2 cửa sổ", x: "Khoét mặt trước thật to làm màn hình. Mặt sau khoét ô nhỏ cho đèn.", p: ["box"], set: { box: { k: 1 } }, tool: "scissors", steam: "E" },
      { t: "Cắm ngôi sao", x: "Cắt sao bằng bìa, cắm vào que xiên, gắn que vào đáy hộp.", p: ["star", "stick"], tool: "glue", steam: "A" },
      { t: "Dán màn hình giấy", x: "Dán tờ giấy trắng căng kín cửa trước.", p: ["screen"], tool: "tape", steam: "T", why: "Giấy mỏng cho một phần ánh sáng đi qua, nên bóng hiện rõ." },
      { t: "Bật đèn pin", x: "Tắt đèn phòng, chiếu đèn từ phía sau. Bóng sao hiện ra!", p: ["torch"], set: { torch: { g: 1 }, screen: { g: 1 } }, steam: "S", why: "Ánh sáng đi thẳng. Ngôi sao chắn ánh sáng nên tạo ra bóng hình sao." },
    ],
    ask: ["Đưa ngôi sao lại gần đèn, bóng to hay nhỏ đi?", "To ra, vì ngôi sao chắn được nhiều tia sáng hơn."],
  };

  // 5. VÒNG ĐU QUAY
  const wheelSeats = range(6, (i) => [Math.cos(i * 60 * rad) * 0.72, Math.sin(i * 60 * rad) * 0.72]);
  G["AVV5sbswg8qR69LR5o8f"] = {
    title: "Vòng đu quay",
    parts: [
      ["base", "disc", { r: 1.2 }, [0, 0, 0]],
      ...range(3, (i) => ["sk" + i, "skewer", { ab: [[Math.cos(i * 120 * rad) * 0.06, 0.05, Math.sin(i * 120 * rad) * 0.06], [Math.cos(i * 120 * rad) * 0.06, 2.6, Math.sin(i * 120 * rad) * 0.06]] }]),
      ["top", "disc", { r: 0.9, c: "#fde68a" }, [0, 2.6, 0]],
      ...wheelSeats.map(([x, z], i) => ["seat" + i, "seat", { c: COL[i] }, [x, 1.55, z], [0, -i * 60, 0], { n: "ghế bìa" }]),
      ...wheelSeats.map(([x, z], i) => ["th" + i, "str", { a: ["top", [x, 0, z]], b: ["seat" + i, [0, 0.22, 0]] }]),
    ],
    steps: [
      { t: "Cắt đế tròn", x: "Dùng compa vẽ hình tròn trên bìa rồi cắt ra.", p: ["base"], tool: "pencil", steam: "M", why: "Mọi điểm trên đường tròn cách đều tâm, nên đế cân, không nghiêng." },
      { t: "Dựng trụ giữa", x: "Dựng 3 que xiên ở tâm đế, bắn keo cho chắc.", p: ["sk*"], tool: "glue", steam: "E", why: "3 que chụm lại vững hơn 1 que, giống chân máy ảnh." },
      { t: "Làm ghế chữ U", x: "Gấp bìa thành ghế chữ U, dán keo. Dùi lỗ để luồn chỉ.", p: ["seat*"], set: map(ids("seat", 6), (i) => ({ p: [-1.5 + i * 0.6, 0, 1.9], r: [0, 0, 0] })), tool: "glue", steam: "A" },
      { t: "Lắp mái, treo ghế", x: "Gắn đĩa nhỏ lên đỉnh trụ. Treo ghế bằng chỉ.", p: ["top", "seat*", "th*"], tool: "glue", steam: "E", why: "Ghế treo luôn chúc xuống vì trọng lực kéo về phía mặt đất." },
    ],
    ask: ["Ghế ở mép đĩa hay gần tâm sẽ đi nhanh hơn?", "Ở mép. Cùng một vòng quay, ghế ở mép phải đi quãng đường dài hơn."],
  };

  // 6. CHIẾN BINH DÙ BAY
  const chute = range(4, (i) => [Math.cos((45 + i * 90) * rad), Math.sin((45 + i * 90) * rad)]);
  G["BsbCN5qnq6qyr5ks7PG7"] = {
    title: "Chiến binh dù bay",
    parts: [
      ["bag", "nylon", { c: "#ef4444" }, [-1.4, 0, 0.8]],
      ["dome", "dome", { r: 1 }, [0, 2.6, 0], [0, 0, 0], { hid: 1 }],
      ["cup", "cup", { rt: 0.3, rb: 0.22, h: 0.6, c: "#fde68a" }, [0, 1.0, 0]],
      ...chute.map(([x, z], i) => ["th" + i, "str", { a: ["dome", [x * 0.97, 0.09, z * 0.97]], b: ["cup", [x * 0.28, 0.6, z * 0.28]] }]),
    ],
    steps: [
      { t: "Cắt tán dù", x: "Cắt bỏ quai và đáy túi, trải phẳng thành tấm vuông.", p: ["bag"], set: { bag: { s: [0.85, 1, 0.85] } }, tool: "scissors", steam: "E" },
      { t: "Buộc dây vào dù và cốc", x: "Buộc 4 dây dài bằng nhau vào 4 góc dù. Dán đầu kia vào miệng cốc.", p: ["cup", "th*"], set: { bag: { o: 0 }, dome: { o: 1 } }, tool: "tape", steam: "M", why: "Dây dài bằng nhau giúp dù cân, không bị lật." },
      { t: "Thả dù", x: "Có người lớn giữ ghế, thả dù từ trên cao.", set: { dome: { dp: [0, -1, 0] }, cup: { dp: [0, -1, 0] } }, straight: true, risk: ["height"], steam: "S", why: "Tán dù đẩy không khí, không khí cản lại làm dù rơi chậm." },
    ],
    ask: ["Dù to hơn thì rơi nhanh hơn hay chậm hơn?", "Chậm hơn. Tán to đẩy nhiều không khí hơn, lực cản lớn hơn."],
  };

  // 7. TỦ LẠNH MINI
  const fridgeWall = [[-0.33, 0.6], [0.33, 0.6], [-0.33, 1.4], [0.33, 1.4]];
  G["CjIi1zjHvQgsmgMBeT1a"] = {
    title: "Tủ lạnh mini",
    parts: [
      ["box", "box", { w: 1.4, h: 2, d: 1.2, cut: ["f"] }, [0, 0, 0]],
      ["door", "sheet", { w: 1.4, d: 2, cardboard: true, vertical: true, pivot: "left", t: 0.03 }, [-0.7, 1, 0.6], [0, 0, 0], { hid: 1 }],
      ...fridgeWall.map(([x, y], i) => ["w" + i, "wrap", {}, [x, y, -0.53], [90, 0, 0]]),
      ["w4", "wrap", {}, [0, 0.04, 0]],
      ["tab", "torus", { r: 0.06, t: 0.015 }, [0.55, 1, 0.64], [0, 0, 0], { n: "khoen lon" }],
    ],
    steps: [
      { t: "Cắt cửa tủ", x: "Cắt 3 cạnh mặt trước, chừa 1 cạnh làm bản lề.", p: ["box"], set: { box: { k: 1 }, door: { o: 1, r: [0, -110, 0] } }, tool: "scissors", steam: "E", why: "Cạnh chừa lại là bản lề: cửa quay quanh cạnh đó." },
      { t: "Lót vỏ bạc", x: "Dán vỏ mì, bim bim mặt bạc kín bên trong.", p: ["w*"], tool: "glue", steam: "S", why: "Mặt bạc phản xạ nhiệt, bên trong lâu nóng lên hơn." },
      { t: "Sơn trắng bên ngoài", x: "Sơn trắng mặt ngoài. Khô rồi sơn lớp 2.", set: { box: { c: "#f8fafc" }, door: { c: "#f8fafc" } }, tool: "brush", steam: "A" },
      { t: "Tay nắm, đóng cửa", x: "Dán khoen lon làm tay nắm. Đóng cửa lại!", p: ["tab"], set: { door: { r: [0, 0, 0] } }, tool: "glue", steam: "T" },
    ],
    ask: ["Vì sao tủ lạnh thật thường màu trắng hoặc bạc?", "Màu sáng hút ít nhiệt từ ánh nắng, đèn hơn màu tối."],
  };

  // 8. GIỎ HOA QUE KEM
  G["IR5Vw8Y6zI5JO1PmHgb4"] = {
    title: "Giỏ hoa que kem",
    parts: [
      ["base", "sheet", { w: 1.6, d: 1.6, cardboard: true, t: 0.05 }, [0, 0, 0]],
      ["x0", "stick", {}, [-0.5, 0.06, 0], [0, 90, 0]],
      ["x1", "stick", {}, [0.5, 0.06, 0], [0, 90, 0]],
      ...range(8, (i) => ["fo" + i, "stick", {}, [0, 0.09, -0.665 + i * 0.19]]),
      ...range(7, (i) => ["wf" + i, "stick", {}, [-0.6 + i * 0.2, 0.86, 0.72], [0, 90, 90]]),
      ...range(7, (i) => ["wb" + i, "stick", {}, [-0.6 + i * 0.2, 0.86, -0.72], [0, 90, 90]]),
      ...range(7, (i) => ["wl" + i, "stick", {}, [-0.72, 0.86, -0.6 + i * 0.2], [0, 0, 90]]),
      ...range(7, (i) => ["wr" + i, "stick", {}, [0.72, 0.86, -0.6 + i * 0.2], [0, 0, 90]]),
      ["h0", "stick", { ab: [[-0.72, 1.3, 0], [0, 2.5, 0]], roll: 90 }],
      ["h1", "stick", { ab: [[0.72, 1.3, 0], [0, 2.5, 0]], roll: 90 }],
      ...[[-0.35, 1.7, 0.2], [0, 1.85, 0], [0.35, 1.7, 0.2], [-0.2, 1.62, -0.25], [0.25, 1.66, -0.2]]
        .map((p, i) => ["fl" + i, "flower", { c: ["#f472b6", "#facc15", "#fb7185", "#c084fc", "#f9a8d4"][i] }, p, [-30, 0, 0], { n: "hoa giả" }]),
    ],
    steps: [
      { t: "Làm đáy giỏ", x: "Xếp 8 que sát nhau. Dán 2 que ngang bên dưới để giữ.", p: ["x*", "fo*"], tool: "glue", steam: "E", why: "Que ngang vuông góc giữ các que dọc không tách rời." },
      { t: "Dựng vách trước, sau", x: "Dán que đứng sát nhau dọc mép trước và mép sau.", p: ["wf*", "wb*"], tool: "glue", steam: "E" },
      { t: "Dựng vách hai bên", x: "Làm tương tự 2 bên. Giỏ đã thành hình hộp!", p: ["wl*", "wr*"], tool: "glue", steam: "M", why: "1 đáy + 4 vách: hình hộp chữ nhật không nắp." },
      { t: "Làm quai", x: "Dán 2 que chụm đầu thành chữ V ngược.", p: ["h*"], tool: "glue", steam: "E", why: "Hình tam giác rất vững, khó bị bẻ méo." },
      { t: "Đế bìa và hoa", x: "Dán bìa cứng dưới đáy. Cắm hoa vào giỏ.", p: ["base", "fl*"], tool: "glue", steam: "A" },
    ],
    ask: ["Vì sao quai hình chữ V ngược lại chắc?", "Hình tam giác không đổi dáng khi bị ép, nên quai không bị xô lệch."],
  };

  // 9. MÊ CUNG TRỌNG LỰC
  const W = (w, x, z, rotY = 0) => ["sheet", { w, d: 0.05, t: 0.2, cardboard: true }, [x, 0.71, z], [0, rotY, 0], { n: "dải bìa" }];
  G["JeKqwWZCKxG8lwoBdoVo"] = {
    title: "Mê cung trọng lực",
    parts: [
      ["pb0", "bottle", {}, [-1, 0.33, -0.6], [0, 0, -90]],
      ["pb1", "bottle", {}, [-1, 0.33, 0.6], [0, 0, -90]],
      ["board", "sheet", { w: 3, d: 2, cardboard: true, t: 0.05 }, [0, 0.66, 0]],
      ["w0", ...W(3, 0, -0.975)], ["w1", ...W(3, 0, 0.975)], ["w2", ...W(2, -1.475, 0, 90)], ["w3", ...W(2, 1.475, 0, 90)],
      ["w4", ...W(1.8, -0.6, -0.4)], ["w5", ...W(1.8, 0.6, 0.35)], ["w6", ...W(0.8, -0.2, 0.55, 90)], ["w7", ...W(0.8, 0.4, -0.55, 90)],
      ...[[-1.1, -0.15], [-0.2, 0.05], [1.1, -0.15], [0.1, 0.7], [-1.1, 0.7], [1.1, 0.7]].map(([x, z], i) => ["c" + i, "cap", { c: COL[i] }, [x, 0.71, z]]),
      ["ball", "ball", { r: 0.08, c: "#60a5fa" }, [-1.25, 0.71, -0.72]],
    ],
    steps: [
      { t: "Kê 2 chai làm chân", x: "Đặt 2 chai nằm song song làm chân đỡ.", p: ["pb*"], tool: "hand", steam: "E" },
      { t: "Đặt nền, vẽ đường đi", x: "Đặt tấm bìa phẳng nhất lên trên. Vẽ đường đi bằng bút chì.", p: ["board"], tool: "pencil", steam: "M" },
      { t: "Dựng tường bao", x: "Cắt bìa thành dải cao 2 cm. Dán quanh mép nền.", p: ["w0", "w1", "w2", "w3"], tool: "glue", steam: "E" },
      { t: "Dựng tường mê cung", x: "Dán các tường bên trong theo nét vẽ.", p: ["w4", "w5", "w6", "w7"], tool: "glue", steam: "M" },
      { t: "Gắn nắp làm bẫy", x: "Dán nắp chai làm chướng ngại vật.", p: ["c*"], tool: "glue", steam: "A" },
      { t: "Thả bi chạy", x: "Nghiêng nhẹ bảng, dẫn bi về đích!", p: ["ball"], set: { ball: { p: [0.2, 0.71, -0.72] } }, steam: "S", why: "Trọng lực kéo bi về phía thấp. Nghiêng càng nhiều, bi lăn càng nhanh." },
    ],
    ask: ["Vì sao bi lăn nhanh hơn khi nghiêng nhiều?", "Mặt càng dốc, phần trọng lực kéo bi theo dốc càng lớn."],
  };

  // 10. LÌ XÌ TẾT
  G["L5aN6PW2nV7Apr9unD67"] = {
    title: "Bao lì xì Tết",
    parts: [
      ["sheet", "sheet", { w: 1.6, d: 1.2, c: "#dc2626", cardboard: true }, [0, 0, 0.6], [0, 0, 0], { n: "hộp bánh" }],
      ["env", "envelope", {}, [0, 0, 0], [-12, 0, 0], { hid: 1 }],
      ["money", "sheet", { w: 0.8, d: 0.4, tex: "money", c: "#ffffff" }, [0, 0, 1.4], [0, 0, 0], { hid: 1, n: "tiền mừng tuổi" }],
    ],
    steps: [
      { t: "Vẽ khung bao", x: "Vẽ khung bao lì xì lên mặt trong hộp bánh.", p: ["sheet"], tool: "pencil", steam: "M" },
      { t: "Cắt theo nét vẽ", x: "Cắt theo đường bút chì.", set: { sheet: { s: [0.7, 1, 0.8] } }, tool: "scissors", steam: "E" },
      { t: "Gấp và dán", x: "Gấp theo nếp, dán băng dính 2 mặt.", set: { sheet: { o: 0 }, env: { o: 1 } }, tool: "tape", steam: "M", why: "Nếp gấp biến hình phẳng thành chiếc túi có miệng." },
      { t: "Bỏ lộc vào bao", x: "Bỏ tiền mừng tuổi vào. Chúc Tết thôi!", set: { money: { o: 1, p: [0, 1.27, -0.25], r: [-102, 0, 0] } }, tool: "hand", steam: "A" },
    ],
    ask: ["Vì sao bao lì xì thường màu đỏ?", "Người Việt coi màu đỏ là màu may mắn, ấm áp cho năm mới."],
  };

  // 11. CHUÔNG GIÓ
  const chimeX = [-0.6, 0, 0.6], chimeCol = ["#ef4444", "#3b82f6", "#facc15"];
  G["MKGXKgg4z6Xhezldxwaq"] = {
    title: "Chuông gió",
    parts: [
      ...range(3, (i) => ["cup" + i, "cup", { clear: true, c: "#f8fafc", h: 1 }, [-1 + i, 0, 0.8]]),
      ...range(9, (n) => { const i = Math.floor(n / 3), j = n % 3; return ["r" + n, "band", { c: chimeCol[i] }, [chimeX[i], 2.2 - j * 0.45, 0], [0, 0, 0], { hid: 1, n: "vòng cốc" }]; }),
      ["bar", "stick", { l: 1.6 }, [0, 2.8, 0], [0, 0, 0], { n: "que treo" }],
      ...range(3, (i) => ["th" + i, "str", { a: ["bar", [chimeX[i], 0, 0]], b: [chimeX[i], 1.2, 0] }]),
      ["top", "str", { a: ["bar", [0, 0.02, 0]], b: [0, 3.6, 0] }],
    ],
    steps: [
      { t: "Vẽ hoạ tiết", x: "Vẽ sọc, chấm bi lên cốc nhựa. Chờ màu khô.", p: ["cup*"], set: map(ids("cup", 3), (i) => ({ c: ["#fca5a5", "#93c5fd", "#fde68a"][i] })), tool: "brush", steam: "A" },
      { t: "Cắt cốc thành vòng", x: "Cắt ngang thân cốc thành các vòng nhỏ.", set: { "cup*": { o: 0 }, ...map(ids("r", 9), (n) => ({ o: 1, p: [-0.8 + (n % 3) * 0.8, 0.07, 0.4 + Math.floor(n / 3) * 0.8] })) }, tool: "scissors", steam: "E" },
      { t: "Xâu vòng vào dây", x: "Buộc vòng vào dây chỉ, cách đều nhau.", p: ["bar", "th*", "r*"], tool: "hand", steam: "M", why: "Vòng cách đều sẽ chạm nhẹ vào nhau khi gió thổi." },
      { t: "Treo chỗ có gió", x: "Buộc dây treo phía trên, treo ở cửa sổ.", p: ["top"], tool: "hand", steam: "S", why: "Gió làm các vòng va nhau, không khí rung lên thành tiếng kêu." },
    ],
    ask: ["Vòng to và vòng nhỏ, vòng nào kêu trầm hơn?", "Vòng to thường kêu trầm hơn vì nó rung chậm hơn."],
  };

  // 12. TÚI TOTE TỪ VỎ MÌ GÓI
  const tote = (extra = {}) => ({
    w: range(8, (i) => ["w" + i, "wrap", {}, [-1.2 + (i % 4) * 0.8, 0, -0.1 + Math.floor(i / 4) * 0.6]]),
    st: range(8, (i) => ["st" + i, "sheet", { w: 1.6, d: 0.12, tex: "wrap", c: "#ffffff", shiny: true }, [0, 0, -0.45 + i * 0.13], [0, 0, 0], { hid: 1, n: "nan vỏ mì" }]),
    h: [["h0", "handle", { c: extra.hc || "#3b82f6" }, [0, 1.4, 0.18]], ["h1", "handle", { c: extra.hc || "#3b82f6" }, [0, 1.4, -0.18]]].map((x) => [...x, [0, 0, 0], { hid: 1, n: "quai túi" }]),
  });
  const t12 = tote();
  G["OwVsXoPtNKZD2hfYIsQs"] = {
    title: "Túi tote từ vỏ mì",
    parts: [
      ...t12.w, ...t12.st,
      ["fab", "sheet", { w: 1.7, d: 1.1, tex: "wrap", c: "#ffffff", shiny: true }, [0, 0.02, 0], [0, 0, 0], { hid: 1 }],
      ["bag", "totebag", {}, [0, 0, 0], [0, 0, 0], { hid: 1 }],
      ...range(3, (i) => ["ny" + i, "nylon", { c: ["#3b82f6", "#22c55e", "#f97316"][i] }, [-1.3 + i * 1.3, 0, 1.6]]),
      ...t12.h,
    ],
    steps: [
      { t: "Cắt viền vỏ mì", x: "Cắt bỏ viền cứng của 20–30 vỏ mì.", p: ["w*"], tool: "scissors", steam: "E" },
      { t: "Gấp thành nan", x: "Gấp dọc nhiều lần thành nan dài, dày.", set: { "w*": { o: 0 }, "st*": { o: 1 } }, tool: "hand", steam: "E", why: "Gấp nhiều lớp làm nan dày lên, cứng hơn nhiều lần." },
      { t: "Dán thành tấm \"vải\"", x: "Xếp nan sát nhau, dán băng dính bản rộng phủ kín.", set: { "st*": { o: 0 }, fab: { o: 1 } }, tool: "tape", steam: "T" },
      { t: "Gập thành túi", x: "Gập đôi tấm \"vải\", dán kín 2 cạnh bên.", set: { fab: { o: 0 }, bag: { o: 1 } }, tool: "tape", steam: "M" },
      { t: "Tết quai túi", x: "Cắt túi nilon thành sợi, tết thành 2 quai chắc.", p: ["ny*"], set: { "ny*": { o: 0 }, "h*": { o: 1 } }, tool: "hand", steam: "A", why: "Tết 3 sợi vào nhau chia đều lực kéo, quai khó đứt." },
    ],
    ask: ["Vì sao tấm vỏ mì không thấm nước?", "Vỏ mì làm từ nhựa và nhôm mỏng, nước không đi qua được."],
  };

  // 13. SIÊU XE TÁI CHẾ
  const wheels = [[-0.6, 0.55], [-0.6, -0.55], [0.6, 0.55], [0.6, -0.55]];
  G["TjpMemFdqH32Slc6vxiy"] = {
    title: "Siêu xe tái chế",
    parts: [
      ...range(4, (i) => ["can" + i, "can", { c: COL[i] }, [-1.5 + i, 0, 1.6]]),
      ...wheels.map(([x, z], i) => ["wh" + i, "wheel", {}, [x, 0.33, z], [0, 0, 0], { hid: 1, n: "bánh xe" }]),
      ["ax0", "skewer", { ab: [[-0.6, 0.33, -0.64], [-0.6, 0.33, 0.64]] }],
      ["ax1", "skewer", { ab: [[0.6, 0.33, -0.64], [0.6, 0.33, 0.64]] }],
      ["car", "bottle", { label: "#ef4444", capc: "#111827" }, [-1, 0.7, 0], [0, 0, -90]],
      ["sp", "sheet", { w: 0.45, d: 1, t: 0.04, cardboard: true }, [-0.95, 1.2, 0], [0, 0, 0], { n: "bìa" }],
      ["fin0", "sheet", { w: 0.3, d: 0.04, t: 0.22, cardboard: true }, [-0.95, 0.98, 0.28], [0, 0, 0], { n: "bìa" }],
      ["fin1", "sheet", { w: 0.3, d: 0.04, t: 0.22, cardboard: true }, [-0.95, 0.98, -0.28], [0, 0, 0], { n: "bìa" }],
    ],
    steps: [
      { t: "Cắt đáy lon làm bánh", x: "Người lớn cắt lấy 4 đáy lon làm bánh xe.", p: ["can*"], set: { "can*": { o: 0 }, ...map(ids("wh", 4), (i) => ({ o: 1, p: [-1.2 + i * 0.8, 0.33, 1.6] })) }, tool: "scissors", steam: "T" },
      { t: "Lắp trục và bánh", x: "Xuyên que tre qua tâm 2 bánh, gắn keo.", p: ["ax*", "wh*"], tool: "glue", steam: "T", why: "Bánh xe quay quanh trục nên ma sát nhỏ hơn nhiều so với kéo lê." },
      { t: "Đặt thân xe", x: "Khoét buồng lái trên chai. Gắn chai lên 2 trục.", p: ["car"], set: { car: { k: 1 } }, tool: "glue", steam: "E" },
      { t: "Gắn cánh gió", x: "Cắt bìa làm cánh gió, dán ở đuôi xe.", p: ["sp", "fin*"], tool: "glue", steam: "A" },
    ],
    ask: ["Vì sao bánh xe phải tròn và đúng tâm?", "Bánh tròn đúng tâm thì trục luôn ở cùng độ cao, xe chạy êm, không xóc."],
  };

  // 14. CÁP TREO
  const tower = (pre, x) => {
    const out = [];
    [-0.15, 0.15].forEach((dx, k) => {
      out.push([pre + (k * 3), "stick", { ab: [[x + dx, 0, 0.6], [x + dx, 1.6, 0]], roll: 90 }]);
      out.push([pre + (k * 3 + 1), "stick", { ab: [[x + dx, 0, -0.6], [x + dx, 1.6, 0]], roll: 90 }]);
      out.push([pre + (k * 3 + 2), "stick", { ab: [[x + dx, 0.55, -0.4], [x + dx, 0.55, 0.4]] }]);
    });
    out.push([pre + 6, "stick", { ab: [[x - 0.25, 1.62, 0], [x + 0.25, 1.62, 0]] }]);
    return out;
  };
  G["ZpfvvYPNsEbKiQnSTfOq"] = {
    title: "Hệ thống cáp treo",
    parts: [
      ...tower("tl", -2), ...tower("tr", 2),
      ["cable", "str", { a: [-2, 1.66, 0], b: [2, 1.66, 0], c: "#e2e8f0" }],
      ["cab", "milk", { s: 0.5 }, [-1.2, 0.72, 0]],
      ["hook", "str", { a: ["cab", [0, 0.75, 0]], b: ["cab", [0, 0.94, 0]], c: "#94a3b8" }],
    ],
    steps: [
      { t: "Tháp chữ A thứ nhất", x: "Dán que kem thành 2 chữ A, nối đỉnh lại.", p: ["tl*"], tool: "tape", steam: "E", why: "Hình tam giác giúp tháp đứng vững, không bị xô ngang." },
      { t: "Tháp thứ hai", x: "Làm tháp giống hệt, đặt cách tháp đầu một đoạn.", p: ["tr*"], tool: "tape", steam: "M" },
      { t: "Căng dây cáp", x: "Buộc chỉ nối đỉnh 2 tháp, kéo thật căng.", p: ["cable"], tool: "hand", steam: "S", why: "Dây càng căng càng ít võng khi treo cabin." },
      { t: "Treo cabin", x: "Cắt nắp hộp sữa làm cabin. Móc lên dây bằng ghim.", p: ["cab", "hook"], set: { cab: { k: 1 } }, tool: "scissors", steam: "E" },
      { t: "Chở hàng", x: "Bỏ vật nhẹ vào cabin, kéo cabin chạy trên dây.", set: { cab: { p: [1.2, 0.72, 0] } }, straight: true, steam: "S", why: "Lực căng của dây giữ cabin không rơi xuống." },
    ],
    ask: ["Cabin nặng hơn thì dây võng nhiều hay ít?", "Nhiều hơn. Muốn ít võng, hãy kéo dây căng hơn hoặc dùng dây chắc hơn."],
  };

  // 15. BÀN UỐNG NƯỚC 3 TẦNG
  const canRing = (pre, L) => range(12, (i) => [pre + i, "can", { c: COL[(i + L) % 8] }, [Math.cos(i * 30 * rad) * 1.25, 0.05 + L * 1.25, Math.sin(i * 30 * rad) * 1.25]]);
  G["ZzDzXIETqGb0zIAkaCJE"] = {
    title: "Bàn uống nước 3 tầng",
    parts: [
      ...range(4, (i) => ["d" + i, "disc", { r: 1.7 }, [0, i * 1.25, 0]]),
      ...canRing("cA", 0), ...canRing("cB", 1), ...canRing("cC", 2),
    ],
    steps: [
      { t: "Cắt 4 tấm bìa tròn", x: "Vẽ 4 hình tròn bằng nhau rồi cắt ra. Đặt 1 tấm làm đáy.", p: ["d0"], tool: "scissors", steam: "M" },
      { t: "Tầng 1", x: "Dán 12 lon đứng quanh mép, đặt tấm bìa lên trên.", p: ["cA*", "d1"], tool: "glue", steam: "E", why: "Lon hình trụ đứng thẳng chịu lực ép rất tốt." },
      { t: "Tầng 2", x: "Lặp lại: 12 lon và 1 tấm bìa.", p: ["cB*", "d2"], tool: "glue", steam: "M" },
      { t: "Tầng 3", x: "Thêm tầng cuối. Bàn đã cao 3 tầng!", p: ["cC*", "d3"], tool: "glue", steam: "M", why: "Lực đè chia đều cho 36 lon, mỗi lon chỉ chịu một phần nhỏ." },
    ],
    ask: ["Vì sao xếp lon cách đều quanh vòng tròn?", "Lon cách đều thì lực chia đều, bàn không bị nghiêng hay lún một bên."],
  };

  // 16. CÂY THÔNG NOEL
  G["fsf4FAGBKwSb4budH71S"] = {
    title: "Cây thông Noel",
    parts: [
      ...range(3, (i) => ["pb" + i, "pbag", {}, [0, 0, 0]]),
      ["core", "cone", { r: 0.75, h: 2.2, c: "#e7d3b5" }, [0, 0, 0], [0, 0, 0], { n: "bìa mềm" }],
      ...range(4, (i) => ["tu" + i, "sheet", { w: 1.6, d: 0.3, tex: "fringe", c: "#ffffff" }, [1.8, 0, -0.6 + i * 0.4], [0, 0, 0], { hid: 1, n: "dải tua rua" }]),
      ...range(4, (i) => ["fr" + i, "cone", { r: 0.86 - i * 0.17, h: 0.95, tex: "fringe", open: true }, [0, i * 0.42, 0], [0, 0, 0], { hid: 1 }]),
      ["star", "star", { r: 0.22, ri: 0.1, d: 0.04 }, [0, 2.38, 0]],
    ],
    steps: [
      { t: "Cuộn nón làm lõi", x: "Cuộn bìa mềm thành hình nón, dán băng dính.", p: ["core"], tool: "tape", steam: "M", why: "Hình nón: đáy tròn, đỉnh nhọn, rất giống dáng cây thông." },
      { t: "Cắt tua rua", x: "Cắt túi giấy thành dải, cắt nhiều đường song song.", set: { "pb*": { o: 0 }, "tu*": { o: 1 } }, tool: "scissors", steam: "A" },
      { t: "Dán tua rua từ dưới lên", x: "Bôi hồ mép trên, quấn quanh nón từ đáy lên đỉnh.", set: { "tu*": { o: 0 }, "fr*": { o: 1 } }, tool: "glue", steam: "A", why: "Lớp trên phủ lên mép lớp dưới, giống lá cây thật." },
      { t: "Gắn ngôi sao", x: "Cắt sao từ giấy thừa, gắn lên đỉnh.", p: ["star"], tool: "glue", steam: "A" },
    ],
    ask: ["Vì sao phải dán lớp dưới trước?", "Để lớp trên che mép dán của lớp dưới, cây trông dày và đẹp hơn."],
  };

  // 17. KHINH KHÍ CẦU GIẤY
  const balloonStr = range(4, (i) => [Math.cos((45 + i * 90) * rad), Math.sin((45 + i * 90) * rad)]);
  G["gtYbxDUOnEYLlnipXbjJ"] = {
    title: "Khinh khí cầu giấy",
    parts: [
      ...range(2, (i) => ["pb" + i, "pbag", {}, [0, 0, 0]]),
      ...range(6, (i) => ["go" + i, "sheet", { w: 0.5, d: 1.2, c: COL[i] }, [-1.5 + i * 0.6, 0, 1.4], [0, 0, 0], { hid: 1, n: "mảnh giấy" }]),
      ["env", "balloon", { r: 0.9 }, [0, 1.1, 0], [0, 0, 0], { hid: 1 }],
      ["bask", "box", { w: 0.4, h: 0.3, d: 0.4, c: "#b08356", cut: ["t"] }, [0, 0, 0], [0, 0, 0], { hid: 1, n: "giỏ giấy" }],
      ...balloonStr.map(([x, z], i) => ["th" + i, "str", { a: ["bask", [x * 0.25, 0.3, z * 0.25]], b: ["env", [x * 0.2, 0.03, z * 0.2]] }]),
    ],
    steps: [
      { t: "Cắt và tô 6 mảnh", x: "Cắt túi giấy thành 6 mảnh hình thang. Tô màu thật rực rỡ.", set: { "pb*": { o: 0 }, "go*": { o: 1 } }, tool: "scissors", steam: "A" },
      { t: "Dán thành quả cầu", x: "Bôi hồ mép các mảnh, dán chồng lên nhau thành khối phồng.", set: { "go*": { o: 0 }, env: { o: 1 } }, tool: "glue", steam: "M", why: "Ghép nhiều mảnh cong quanh một trục sẽ ra khối tròn, như múi bưởi." },
      { t: "Gấp giỏ treo", x: "Gấp giấy thừa thành hộp vuông nhỏ, dùi 4 lỗ ở góc.", set: { bask: { o: 1, k: 1 } }, tool: "awl", steam: "E" },
      { t: "Nối dây", x: "Luồn 4 sợi dây nối giỏ với khí cầu.", set: { "th*": { o: 1 } }, tool: "hand", steam: "E" },
    ],
    ask: ["Vì sao khinh khí cầu thật bay lên được?", "Không khí nóng nhẹ hơn không khí lạnh xung quanh nên nổi lên, kéo theo cả khí cầu."],
  };

  // 18. ĐƯỜNG ĐUA BI
  const track = [[[-1.9, 0.78, 0], [-0.6, 0.5, 0]], [[-0.6, 0.5, 0], [0.7, 0.24, 0]], [[0.7, 0.24, 0], [2, 0.02, 0]]];
  G["hf2OZufsJXtOKZrqC0qW"] = {
    title: "Đường đua bi",
    parts: [
      ["bk0", "book", { c: "#2563eb" }, [-2, 0, 0]],
      ["bk1", "book", { c: "#dc2626" }, [-2, 0.25, 0]],
      ["bk2", "book", { c: "#16a34a" }, [-2, 0.5, 0]],
      ["card", "sheet", { w: 1.6, d: 1.2, cardboard: true }, [0, 0, 1.6]],
      ...track.map((ab, i) => ["ch" + i, "chan", { ab, l: 1.5 }, null, null, { hid: 1, n: "máng bìa" }]),
      ["m0", "ball", { r: 0.08, c: "#60a5fa" }, [-1.8, 0.78, 0]],
      ["m1", "ball", { r: 0.08, c: "#f472b6" }, [-1.6, 0.74, 0]],
    ],
    steps: [
      { t: "Chồng sách", x: "Chồng 3 cuốn sách để làm dốc.", p: ["bk*"], tool: "hand", steam: "E" },
      { t: "Cắt và gấp máng", x: "Cắt bìa thành dải rộng 10–15 cm. Gập 2 mép lên thành máng.", p: ["card"], set: { card: { o: 0 }, ...map(ids("ch", 3), (i) => ({ o: 1, p: [0, 0, 1.2 + i * 0.5], r: [0, 0, 0] })) }, tool: "scissors", steam: "E", why: "Thành máng giữ bi không lăn ra ngoài." },
      { t: "Nối máng thành dốc", x: "Nối các máng bằng băng dính. Kê đầu cao lên sách.", p: ["ch*"], tool: "tape", steam: "M" },
      { t: "Đặt bi ở đỉnh", x: "Đặt 2 viên bi ở đầu dốc.", p: ["m*"], tool: "hand", steam: "S" },
      { t: "Thả bi!", x: "Buông tay. Bi lăn nhanh dần!", set: { m0: { p: [2.25, 0.02, 0] }, m1: { p: [2.05, 0.02, 0] } }, straight: true, steam: "S", why: "Thế năng ở chỗ cao biến thành động năng: bi càng xuống thấp càng nhanh." },
    ],
    ask: ["Kê sách cao hơn thì bi về đích nhanh hơn không?", "Có. Dốc cao hơn cho bi nhiều thế năng hơn, nên bi chạy nhanh hơn."],
  };

  // 19. ĐỒNG HỒ KHỔNG LỒ
  const clockAt = (deg, r, z = 0.36) => [Math.sin(deg * rad) * r, 1.05 + Math.cos(deg * rad) * r, z];
  G["iMJgisaOBTDSWRCuLVDo"] = {
    title: "Đồng hồ khổng lồ",
    parts: [
      ...range(6, (i) => ["mk" + i, "milk", {}, [i % 2 ? 1.5 : 0, 0.35 + Math.floor(i / 2) * 0.7, 0], [0, 0, 90]]),
      ...range(12, (i) => ["c" + i, "cap", { c: COL[i % 4] }, clockAt(i * 30, 0.85), [90, 0, 0]]),
      ["hh", "stick", { ab: [[0, 1.05, 0.44], clockAt(-60, 0.45, 0.44)], roll: 90 }, null, null, { n: "kim giờ" }],
      ["mm", "stick", { ab: [[0, 1.05, 0.47], clockAt(60, 0.7, 0.47)], roll: 90 }, null, null, { n: "kim phút" }],
      ["pin", "skewer", { l: 0.3 }, [0, 1.05, 0.46], [0, -90, 0]],
    ],
    steps: [
      { t: "Cắt đầu hộp sữa", x: "Cắt phần đầu có nắp của 6 hộp, dùng vỏ thừa dán kín miệng hộp.", set: map(ids("mk", 6), (i) => ({ p: [-2.2 + i * 0.88, 0, 1.6], r: [0, 0, 0], k: 1 })), tool: "scissors", steam: "E" },
      { t: "Ghép mặt đồng hồ", x: "Đặt nằm 6 hộp sát nhau, dán thành tấm lớn.", p: ["mk*"], tool: "glue", steam: "E" },
      { t: "Gắn 12 nắp làm số", x: "Dán 12 nắp chai thành vòng tròn, cách đều nhau.", p: ["c*"], tool: "glue", steam: "M", why: "Vòng tròn 360° chia 12 phần: mỗi số cách nhau 30°." },
      { t: "Lắp kim", x: "Ghim 2 que vào tâm bằng que xiên. Kim dài chỉ phút, kim ngắn chỉ giờ.", p: ["hh", "mm", "pin"], tool: "awl", steam: "M" },
    ],
    why: "Đồng hồ đang chỉ 10 giờ 10 phút",
    ask: ["Kim phút quay 1 vòng thì kim giờ đi được bao xa?", "Kim giờ đi được 1 số, tức 1/12 vòng tròn."],
  };

  // 20. THUYỀN GIÓ 2 THÂN
  G["okECfO9Ks8VSUPu4REZz"] = {
    title: "Thuyền gió 2 thân",
    parts: [
      ["pb0", "bottle", { label: "#0ea5e9" }, [-1, 0.33, -0.6], [0, 0, -90]],
      ["pb1", "bottle", { label: "#0ea5e9" }, [-1, 0.33, 0.6], [0, 0, -90]],
      ...range(5, (i) => ["sk" + i, "stick", {}, [-0.7 + i * 0.35, 0.68, 0], [0, 90, 0]]),
      ["cu0", "cup", { c: "#fde68a" }, [0.2, 1.08, -0.3], [0, 0, 90]],
      ["cu1", "cup", { c: "#fde68a" }, [0.2, 1.08, 0.3], [0, 0, 90]],
      ["wat", "water", { w: 7, d: 4 }, [0.5, -0.15, 0], [0, 0, 0], { hid: 1, n: "chậu nước" }],
    ],
    steps: [
      { t: "Gắn que lên 2 chai", x: "Đặt 2 chai song song. Dán que đè lưỡi ngang qua 2 chai.", p: ["pb*", "sk*"], tool: "glue", steam: "E", why: "2 thân cách xa nhau giúp thuyền khó bị lật." },
      { t: "Gắn cốc làm buồm", x: "Dán 2 cốc nằm ngang, miệng cốc quay ra sau.", p: ["cu*"], tool: "glue", steam: "S", why: "Miệng cốc hứng gió như cánh buồm, gió đẩy thuyền đi." },
      { t: "Thả xuống nước", x: "Đặt thuyền vào chậu nước.", set: { wat: { o: 1 } }, steam: "S", why: "Chai rỗng chứa đầy không khí, nhẹ hơn nước nên nổi." },
      { t: "Thổi gió!", x: "Thổi vào miệng cốc. Thuyền chạy!", set: { "pb*": { dp: [1.2, 0, 0] }, "sk*": { dp: [1.2, 0, 0] }, "cu*": { dp: [1.2, 0, 0] } }, straight: true, steam: "S", why: "Gió đẩy vào cốc, thuyền bị đẩy đi theo hướng gió." },
    ],
    ask: ["Thuyền 1 thân hay 2 thân khó lật hơn?", "2 thân. Chân đế rộng hơn nên thuyền dễ tự cân lại khi nghiêng."],
  };

  // 21. KỆ ĐỰNG BÚT
  const penCups = range(6, (i) => [-0.7 + (i % 3) * 0.7, Math.floor(i / 3) ? 0.35 : -0.35]);
  const penH = [1, 0.8, 0.6, 0.9, 0.7, 0.5];
  G["pW5skM9LnrhkMWu0yorh"] = {
    title: "Kệ đựng bút",
    parts: [
      ["base", "sheet", { w: 2.2, d: 1.4, cardboard: true, t: 0.05 }, [0, 0, 0]],
      ...penCups.map(([x, z], i) => ["cu" + i, "cup", { rt: 0.32, rb: 0.25, h: 1 }, [x, 0.05, z]]),
      ...[0, 1, 3, 4].map((k, i) => ["pen" + i, "pen", { c: COL[i] }, [penCups[k][0], 0.1, penCups[k][1]], [8, 0, (i % 2 ? 1 : -1) * 6], { n: "bút" }]),
    ],
    steps: [
      { t: "Cắt cốc cao thấp", x: "Cắt bớt miệng cốc để có nhiều chiều cao khác nhau.", set: map(ids("cu", 6), (i) => ({ p: [-1.5 + i * 0.6, 0, 1.5], s: [1, penH[i], 1] })), tool: "scissors", steam: "M", why: "Xếp cốc từ thấp đến cao giúp nhìn thấy và lấy bút dễ hơn." },
      { t: "Trang trí cốc", x: "Vẽ, dán giấy màu lên cốc.", set: map(ids("cu", 6), (i) => ({ c: ["#fecaca", "#bfdbfe", "#fde68a", "#bbf7d0", "#fbcfe8", "#ddd6fe"][i] })), tool: "brush", steam: "A" },
      { t: "Gắn cốc lên đế", x: "Bắn keo gắn cốc lên tấm bìa. Cốc thấp ở trước.", p: ["base", "cu*"], tool: "glue", steam: "E" },
      { t: "Cắm bút vào", x: "Xếp bút màu vào từng cốc.", p: ["pen*"], tool: "hand", steam: "A" },
    ],
    ask: ["Vì sao cốc thấp nên đặt phía trước?", "Để không che cốc cao phía sau, em lấy bút dễ dàng."],
  };

  // 22. ĐÈN LỒNG NGÔI SAO
  const patch = [[0, 0.3], [-0.3, 0], [0.3, 0], [-0.15, -0.3], [0.15, -0.3]];
  G["s3jTEpyD0sylVJAUSMkD"] = {
    title: "Đèn lồng ngôi sao",
    parts: [
      ["cb0", "sheet", { w: 1.6, d: 1.6, cardboard: true }, [0, 0, 0]],
      ["cb1", "sheet", { w: 1.6, d: 1.6, cardboard: true }, [0, 0, 0]],
      ["fa", "star", { r: 1, ri: 0.42, d: 0.04, c: "#c8a27a", hole: true }, [0, 1.4, 0], [0, 0, 0], { hid: 1, n: "khung sao" }],
      ["fb", "star", { r: 1, ri: 0.42, d: 0.04, c: "#c8a27a", hole: true }, [0, 1.4, 0.09], [0, 0, 0], { hid: 1, n: "khung sao" }],
      ...range(4, (i) => ["ny" + i, "nylon", { c: COL[i] }, [0, 0, 0]]),
      ...patch.map(([x, y], i) => ["pc" + i, "sheet", { w: 0.6, d: 0.6, o: 0.7, c: COL[i] }, [x, 1.4 + y, 0.045], [90, 0, 0], { hid: 1, n: "mẩu nilon" }]),
      ["hang", "str", { a: ["fa", [0, 1, 0.045]], b: [0, 3.5, 0.045] }],
    ],
    steps: [
      { t: "Cắt 2 khung sao", x: "Người lớn dùng dao rọc giấy cắt 2 khung sao giống nhau.", set: { "cb*": { o: 0 }, fa: { o: 1, p: [-1.2, 0.02, 1.4], r: [-90, 0, 0] }, fb: { o: 1, p: [1.2, 0.02, 1.4], r: [-90, 0, 0] } }, tool: "cutter", steam: "M", why: "Ngôi sao 5 cánh có 5 trục đối xứng." },
      { t: "Dán nilon vào khung", x: "Dán mẩu nilon chồng lên nhau, phủ kín lỗ khung thứ nhất.", p: ["fa", "pc*"], set: { "ny*": { o: 0 } }, tool: "glue", steam: "A", why: "Ánh sáng đi qua nilon màu sẽ mang màu của nilon." },
      { t: "Ép khung thứ hai", x: "Dán khung thứ hai lên trên, kẹp chặt lớp nilon.", p: ["fb"], tool: "glue", steam: "E" },
      { t: "Treo lên", x: "Đục lỗ ở đỉnh sao, xỏ dây, treo chỗ có ánh sáng.", p: ["hang"], tool: "cutter", steam: "S" },
    ],
    ask: ["Vì sao đèn lồng sáng màu khi để trước ánh đèn?", "Nilon trong cho ánh sáng đi qua và nhuộm màu ánh sáng đó."],
  };

  // 23. ĐÈN CHÙM NHIỀU MÀU
  const chand = range(12, (i) => (i < 8 ? [Math.cos(i * 45 * rad) * 0.7, Math.sin(i * 45 * rad) * 0.7] : [Math.cos((i - 8) * 90 * rad + 0.8) * 0.3, Math.sin((i - 8) * 90 * rad + 0.8) * 0.3]));
  G["teml44mkllytKnxdtSRW"] = {
    title: "Đèn chùm nhiều màu",
    parts: [
      ...range(2, (i) => ["pb" + i, "pbag", {}, [0, 0, 0]]),
      ...range(8, (i) => ["tu" + i, "sheet", { w: 1.6, d: 0.22, c: "#e7d3b5" }, [1.8, 0, -0.9 + i * 0.3], [0, 0, 0], { hid: 1, n: "dải giấy" }]),
      ["sk", "skewer", {}, [-0.5, 0.02, 2], [0, 0, 0]],
      ["disc", "disc", { r: 0.9 }, [0, 3, 0]],
      ["hang", "str", { a: ["disc", [0, 0.05, 0]], b: [0, 4.4, 0] }],
      ...chand.map(([x, z], i) => ["sp" + i, "spiral", { c: COL[i % 6], l: 1.1 }, [x, 3, z], [0, 0, 0], { hid: 1, n: "lò xo giấy" }]),
    ],
    steps: [
      { t: "Cắt dải giấy", x: "Cắt túi giấy thành dải rộng 2–3 cm, dài 15–20 cm.", set: { "pb*": { o: 0 }, "tu*": { o: 1 } }, tool: "scissors", steam: "M" },
      { t: "Tô màu", x: "Tô mỗi dải một màu. Chờ khô.", set: map(ids("tu", 8), (i) => ({ c: COL[i % 6] })), tool: "brush", steam: "A" },
      { t: "Cuốn thành lò xo", x: "Cuốn chặt dải giấy quanh que xiên rồi rút que ra.", p: ["sk"], set: { "tu*": { o: 0 }, ...map(ids("sp", 12), (i) => ({ o: 1, p: [-1.8 + i * 0.3, 0.06, 1.3], r: [0, 0, 90] })) }, tool: "hand", steam: "S", why: "Giấy bị cuốn chặt sẽ \"nhớ\" hình xoắn, thành lò xo." },
      { t: "Treo lò xo vào đế", x: "Đục lỗ giữa đĩa bìa, luồn dây treo. Dán lò xo quanh mép.", p: ["disc", "hang", "sp*"], set: { sk: { o: 0 } }, tool: "glue", steam: "E", why: "Lò xo xếp cân quanh tâm thì đèn treo không bị nghiêng." },
    ],
    ask: ["Kéo dãn lò xo giấy rồi thả ra, chuyện gì xảy ra?", "Nó co lại một phần nhờ tính đàn hồi, nhưng kéo mạnh quá sẽ dãn hẳn."],
  };

  // 24. TÚI TOTE ĐAN NONG MỐT
  const t24 = tote({ hc: "#1e3a8a" });
  G["vdf1UNC8EySCPEE43g1T"] = {
    title: "Túi tote đan nong mốt",
    parts: [
      ...t24.w, ...t24.st,
      ["wv", "sheet", { w: 1.7, d: 1.2, tex: "weave", c: "#ffffff" }, [0, 0.02, 0], [0, 0, 0], { hid: 1, n: "tấm đan" }],
      ["jean", "sheet", { w: 1.6, d: 1.2, c: "#1e3a8a" }, [0, 0, 1.8], [0, 0, 0], { n: "vải jean" }],
      ["bag", "totebag", { tex: "weave", lining: true }, [0, 0, 0], [0, 0, 0], { hid: 1 }],
      ...t24.h,
    ],
    steps: [
      { t: "Cắt viền vỏ mì", x: "Cắt bỏ viền cứng của vỏ mì.", p: ["w*"], tool: "scissors", steam: "E" },
      { t: "Gấp thành nan", x: "Gấp dọc nhiều lần thành nan dài, dày.", set: { "w*": { o: 0 }, "st*": { o: 1 } }, tool: "hand", steam: "E" },
      { t: "Đan nong mốt", x: "Luồn nan ngang: lên 1, xuống 1. Hàng sau đổi ngược lại.", set: { "st*": { o: 0 }, wv: { o: 1 } }, tool: "hand", steam: "M", why: "Nong mốt là quy luật lặp lên–xuống, giống ô bàn cờ." },
      { t: "Khoá mép tấm đan", x: "Dán keo hoặc khâu quanh mép để nan không tuột.", set: { wv: { s: [0.96, 1, 0.96] } }, tool: "glue", steam: "E" },
      { t: "Cắt lót và quai jean", x: "Cắt vải jean làm lớp lót và 2 quai.", p: ["jean"], set: { h0: { o: 1, p: [-0.6, 0.04, 2.9], r: [-90, 0, 0] }, h1: { o: 1, p: [0.6, 0.04, 2.9], r: [-90, 0, 0] } }, tool: "scissors", steam: "A" },
      { t: "Ráp thành túi", x: "May tấm đan bọc ngoài lớp lót, gắn quai.", p: ["h*"], set: { wv: { o: 0 }, jean: { o: 0 }, bag: { o: 1 } }, tool: "needle", steam: "E" },
    ],
    ask: ["Vì sao đan chặt tay thì túi bền hơn?", "Các nan ép chặt vào nhau tạo ma sát lớn nên không xô lệch, tuột ra."],
  };

  // 25. CÂY ĐÀO NGÀY TẾT
  const branches = [[[0, 1.6, 0], [-0.9, 2.4, 0.2]], [[0, 1.7, 0], [0.9, 2.5, -0.1]], [[0, 1.9, 0], [-0.5, 2.9, -0.3]], [[0, 1.9, 0], [0.5, 3, 0.3]], [[0, 1.2, 0], [-1, 1.8, -0.2]], [[0, 1.3, 0], [1, 1.9, 0.3]]];
  const blooms = branches.flatMap(([a, b]) => [b, a.map((v, i) => v + (b[i] - v) * 0.65)]);
  G["xOcBn7Bpu605wupce9uV"] = {
    title: "Cây đào ngày Tết",
    parts: [
      ["base", "disc", { r: 1.1 }, [0, 0, 0]],
      ["tb0", "tube", { r: 0.18, h: 1 }, [0, 0.05, 0]],
      ["tb1", "tube", { r: 0.18, h: 1 }, [0, 1.05, 0]],
      ...branches.map((ab, i) => ["tb" + (i + 2), "tube", { r: 0.08, h: 1, ab }]),
      ...range(3, (i) => ["pb" + i, "bottle", {}, [0, 0, 0]]),
      ...blooms.map((p, i) => ["fl" + i, "flower", { r: 0.2 }, p, [(i * 37) % 60 - 30, (i * 53) % 90 - 45, 0], { hid: 1, n: "hoa đáy chai" }]),
    ],
    steps: [
      { t: "Làm thân và cành", x: "Cắt lõi giấy thành đoạn, dán thành thân và cành.", p: ["tb*"], tool: "tape", steam: "E" },
      { t: "Tô màu nâu", x: "Tô thân, cành màu nâu.", set: { "tb*": { c: "#7c4a24" } }, tool: "brush", steam: "A" },
      { t: "Cắt hoa từ đáy chai", x: "Người lớn cắt đáy chai thành bông hoa. Tô màu hồng.", set: { "pb*": { o: 0 }, ...map(ids("fl", 12), (i) => ({ o: 1, p: [-1.8 + (i % 6) * 0.6, 0.02, 1.4 + Math.floor(i / 6) * 0.5], r: [-90, 0, 0] })) }, tool: "scissors", steam: "A", why: "Đáy chai có 5 múi đều nhau, giống bông hoa 5 cánh đối xứng." },
      { t: "Gắn hoa lên cành", x: "Dán hoa lên đầu cành và giữa cành.", p: ["fl*"], tool: "glue", steam: "A" },
      { t: "Gắn cây vào đế", x: "Dán gốc cây vào giữa tấm bìa tròn.", p: ["base"], tool: "glue", steam: "E", why: "Đế rộng làm cây khó đổ hơn." },
    ],
    ask: ["Hoa đào có mấy cánh? Đáy chai có mấy múi?", "Hoa đào có 5 cánh, đáy chai thường cũng có 5 múi: đối xứng thú vị!"],
  };

  // 26. BẢNG VECTƠ
  const vec = [[[-1.2, 0.5], [0.3, 0.5], "#ef4444"], [[-1.2, 1], [0.3, 1], "#ef4444"], [[-0.3, -0.8], [-1, -0.8], "#2563eb"], [[0.3, -0.8], [1, -0.8], "#2563eb"]];
  const at3 = ([x, z], y) => [x, y, z];
  const headBack = ([t, h]) => { const dx = h[0] - t[0], dz = h[1] - t[1], L = Math.hypot(dx, dz); return [h[0] - dx / L * 0.16, h[1] - dz / L * 0.16]; };
  G["xeNbdnOvBGFi9RDw0Rxd"] = {
    title: "Bảng điều hướng vectơ",
    parts: [
      ["board", "sheet", { w: 3, d: 3, tex: "grid", c: "#ffffff", t: 0.05 }, [0, 0, 0], [0, 0, 0], { n: "bìa carton" }],
      ...vec.map(([t], i) => ["cl" + i, "clay", {}, at3(t, 0.05)]),
      ...vec.map(([t, , c], i) => ["cp" + i, "cap", { c, arrow: true }, at3(t, 0.1)]),
      ...vec.map(([t, h], i) => ["vs" + i, "skewer", { c: vec[i][2], w: 0.03, ab: [at3(t, 0.17), at3(headBack([t, h]), 0.17)] }, null, null, { n: "que xiên" }]),
      ...vec.map(([t, h, c], i) => ["ah" + i, "cone", { r: 0.08, h: 0.16, c, ab: [at3(headBack([t, h]), 0.17), at3(h, 0.17)] }, null, null, { n: "mũi tên" }]),
      ["cp4", "cap", { c: "#111827", arrow: false }, [0, 0.05, 0]],
    ],
    steps: [
      { t: "Vẽ hệ trục toạ độ", x: "Kẻ trục Ox, Oy lên tấm bìa.", p: ["board"], tool: "pencil", steam: "M" },
      { t: "Đánh dấu gốc O", x: "Đặt 1 nắp chai ở gốc toạ độ O.", p: ["cp4"], tool: "hand", steam: "M" },
      { t: "Đặt đất nặn", x: "Đặt viên đất nặn ở các điểm gốc của vectơ.", p: ["cl*"], tool: "hand", steam: "E" },
      { t: "2 vectơ cùng hướng", x: "Đặt 2 vectơ đỏ dài song song, chỉ cùng một phía.", p: ["cp0", "cp1", "vs0", "vs1", "ah0", "ah1"], tool: "awl", steam: "M", why: "Cùng hướng: song song và mũi tên chỉ cùng một phía." },
      { t: "2 vectơ ngược hướng", x: "Đặt 2 vectơ xanh ngắn trên cùng 1 đường thẳng, chỉ ngược nhau.", p: ["cp2", "cp3", "vs2", "vs3", "ah2", "ah3"], tool: "awl", steam: "M", why: "Ngược hướng: cùng phương nhưng mũi tên chỉ hai phía đối nhau." },
    ],
    ask: ["2 vectơ đỏ có bằng nhau không?", "Có, nếu chúng cùng hướng và dài bằng nhau, dù nằm ở 2 chỗ khác nhau."],
  };

  root.AI4G = root.AI4G || {};
  root.AI4G.guides3d = G;
})(typeof window !== "undefined" ? window : globalThis);
