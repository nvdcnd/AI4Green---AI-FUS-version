/**
 * Flashcard ôn tập: mỗi bước có phần "Hiểu" thành 1 thẻ (mặt trước: câu hỏi, mặt sau: giải thích),
 * thêm câu hỏi cuối bài. Bấm để lật; In / Lưu PDF in cả 2 mặt cạnh nhau.
 */
const AI4G = window.AI4G;
const esc = AI4G.escapeHtml;
const $ = (id) => document.getElementById(id);
const STEAM = { S: ["Khoa học", "#2563eb"], T: ["Công nghệ", "#7c3aed"], E: ["Kỹ thuật", "#ea580c"], A: ["Nghệ thuật", "#db2777"], M: ["Toán", "#0891b2"] };

export function cardsOf(guide) {
  const cards = guide.steps.filter((s) => s.why).map((s) => ({
    front: `${s.t}: vì sao?`, back: s.why, steam: s.steam || "",
  }));
  if (guide.ask) cards.push({ front: guide.ask[0], back: guide.ask[1], steam: "" });
  return cards;
}

const id = new URLSearchParams(location.search).get("id");
const guide = id && AI4G.guides3d && AI4G.guides3d[id];
if (document.referrer) $("backLink").href = document.referrer;

function render() {
  if (!guide) { $("fcGrid").innerHTML = `<p class="acc-muted">Không tìm thấy dự án.</p>`; return; }
  $("fcTitle").textContent = `Flashcard: ${guide.title}`;
  document.title = `Flashcard: ${guide.title} | AI 4 Green`;
  $("fcGrid").innerHTML = cardsOf(guide).map((c, i) => {
    const tag = STEAM[c.steam];
    return `<button type="button" class="fc" aria-pressed="false" aria-label="Thẻ ${i + 1}: ${esc(c.front)}">
      <span class="fc-face fc-front">${tag ? `<em style="background:${tag[1]}">${c.steam} · ${tag[0]}</em>` : `<em>Câu hỏi lớn</em>`}<b>${esc(c.front)}</b><small>Bấm để lật</small></span>
      <span class="fc-face fc-back"><i class="ri-lightbulb-flash-line" aria-hidden="true"></i>${esc(c.back)}</span>
    </button>`;
  }).join("");
}

$("fcGrid").addEventListener("click", (e) => {
  const c = e.target.closest(".fc");
  if (c) c.setAttribute("aria-pressed", String(c.getAttribute("aria-pressed") !== "true"));
});
$("printBtn").addEventListener("click", () => window.print());
render();
