/**
 * Xưởng ý tưởng trong "Tạo dự án": em tả ý tưởng (+ vẽ tay) → POST /api/ai/idea
 * → Greenie điền sẵn tên, mô tả, vật liệu, các bước và ảnh bìa vào form; em sửa rồi bấm "Đăng dự án".
 */
const AI4G = window.AI4G;
const esc = AI4G.escapeHtml;
const $ = (id) => document.getElementById(id);
const STEAM_COLOR = { S: "#2563eb", T: "#7c3aed", E: "#ea580c", A: "#db2777", M: "#0891b2" };

export function initIdeaHelper({ getUser, getMaterials }) {
  const pad = $("pad");
  if (!pad) return;

  // ---------- Bảng vẽ ----------
  const ctx = pad.getContext("2d");
  const COLORS = ["#1e293b", "#10b981", "#2563eb", "#f59e0b", "#ec4899"];
  let color = COLORS[0], erasing = false, drawing = false, dirty = false;
  const history = [];
  const resetPad = () => { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, pad.width, pad.height); dirty = false; };
  resetPad();
  $("colors").innerHTML = COLORS.map((c, i) => `<button type="button" class="swatch" style="background:${c}" aria-label="Màu ${i + 1}" aria-pressed="${i === 0}" data-c="${c}"></button>`).join("");
  $("colors").addEventListener("click", (e) => {
    const b = e.target.closest("[data-c]");
    if (!b) return;
    color = b.dataset.c; erasing = false;
    $("eraser").setAttribute("aria-pressed", "false");
    $("colors").querySelectorAll(".swatch").forEach((s) => s.setAttribute("aria-pressed", String(s === b)));
  });
  $("eraser").addEventListener("click", () => { erasing = !erasing; $("eraser").setAttribute("aria-pressed", String(erasing)); });
  $("undo").addEventListener("click", () => { const img = history.pop(); if (img) ctx.putImageData(img, 0, 0); if (!history.length) dirty = false; });
  $("clear").addEventListener("click", () => { history.length = 0; resetPad(); });
  const point = (e) => {
    const r = pad.getBoundingClientRect();
    return [(e.clientX - r.left) * pad.width / r.width, (e.clientY - r.top) * pad.height / r.height];
  };
  pad.addEventListener("pointerdown", (e) => {
    drawing = true; pad.setPointerCapture(e.pointerId);
    history.push(ctx.getImageData(0, 0, pad.width, pad.height));
    if (history.length > 20) history.shift();
    ctx.beginPath(); ctx.moveTo(...point(e));
  });
  pad.addEventListener("pointermove", (e) => {
    if (!drawing) return;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.strokeStyle = erasing ? "#fff" : color;
    ctx.lineWidth = erasing ? 28 : 7;
    ctx.lineTo(...point(e)); ctx.stroke();
    dirty = true;
  });
  ["pointerup", "pointercancel"].forEach((t) => pad.addEventListener(t, () => { drawing = false; }));

  // ---------- Ảnh bìa: ghép phác thảo AI (trái) + hình em vẽ (phải) ----------
  const svgUrl = (svg) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  const loadImg = (src) => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = src; });
  async function coverFile(svg) {
    const W = 1200, H = 900, c = document.createElement("canvas");
    const g = c.getContext("2d");
    c.width = W; c.height = H;
    g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
    const sketch = svg ? await loadImg(svgUrl(svg)).catch(() => null) : null;
    if (!sketch && !dirty) return null;
    const both = sketch && dirty;
    const fit = (img, iw, ih, x, w) => { const h = w * ih / iw; g.drawImage(img, x, (H - h) / 2, w, h); };
    if (sketch) fit(sketch, 4, 3, 0, both ? W / 2 : W);   // phác thảo AI: viewBox 400×300
    if (dirty) fit(pad, pad.width, pad.height, both ? W / 2 : 0, both ? W / 2 : W);
    const blob = await new Promise((ok) => c.toBlob(ok, "image/png"));
    return new File([blob], "y-tuong.png", { type: "image/png" });
  }

  // ---------- Điền form ----------
  function setSteps(steps) {
    const box = $("projectStepsContainer");
    box.innerHTML = "";
    steps.forEach(() => $("addStepBtn").click());
    box.querySelectorAll(".step-description").forEach((t, i) => { t.value = steps[i]; });
  }

  async function fill(d) {
    $("projectName").value = d.title;
    $("projectDescription").value = [d.summary, d.science && `💡 ${d.science}`].filter(Boolean).join("\n");
    $("projectMaterialsOther").value = d.materials.join("\n");
    if (d.steps.length) setSteps(d.steps);
    const file = await coverFile(d.svg);
    if (file) {
      const input = $("projectThumbnailFile"), dt = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
      input.dispatchEvent(new Event("change"));    // community.js hiện ảnh xem trước
    }
    $("ideaNotes").hidden = false;
    $("ideaNotes").innerHTML =
      `<p><b>Greenie đã điền sẵn form bên dưới.</b> Em sửa lại cho đúng ý, chọn vật liệu chính rồi bấm "Đăng dự án" nhé!</p>` +
      (d.steam ? `<div class="idea-steam">${d.steam.split("").map((c) => `<span style="background:${STEAM_COLOR[c]}">${c}</span>`).join("")}</div>` : "") +
      (d.safety.length ? `<div class="rec-safety"><i class="ri-shield-flash-fill"></i> Nhờ người lớn khi:<ul>${d.safety.map((s) => `<li>${esc(s)}</li>`).join("")}</ul></div>` : "");
  }

  // ---------- Gọi AI ----------
  $("makeBtn").addEventListener("click", async () => {
    const idea = $("ideaText").value.trim();
    if (idea.length < 5) { $("ideaText").focus(); return AI4G.toast.warning("Kể thêm chút nhé", "Em tả ý tưởng ít nhất vài chữ."); }
    const user = getUser();
    if (!user) return window.requireAuth();
    const btn = $("makeBtn");
    btn.disabled = true;
    btn.innerHTML = `<span class="ai4g-spinner"></span> Greenie đang vẽ…`;
    try {
      const d = await AI4G.api.request("/api/ai/idea", {
        method: "POST", user, timeoutMs: 150000,
        body: { idea, materials: getMaterials(), sketch_base64: dirty ? pad.toDataURL("image/png") : null },
      });
      await fill(d);
      $("projectName").scrollIntoView({ behavior: "smooth", block: "center" });
    } catch (err) {
      AI4G.toast.error("Greenie chưa vẽ được", err.message);
    } finally {
      btn.disabled = false;
      btn.innerHTML = `<i class="ri-magic-line"></i> Greenie phác thảo lại`;
    }
  });
}
