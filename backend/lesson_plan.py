"""
Soạn kế hoạch bài dạy (/api/ai/lesson).

AI chỉ điền NỘI DUNG dạng JSON; khung đề mục do code dựng nên luôn đúng mẫu:
  - THCS/THPT: Phụ lục IV, Công văn 5512/BGDĐT-GDTrH ngày 18/12/2020
    (I. Mục tiêu · II. Thiết bị dạy học và học liệu · III. Tiến trình dạy học, 4 hoạt động,
     mỗi hoạt động a) Mục tiêu b) Nội dung c) Sản phẩm d) Tổ chức thực hiện gồm 4 bước).
  - Tiểu học: mẫu kế hoạch bài dạy theo Công văn 2345/BGDĐT-GDTH ngày 07/6/2021
    (Phụ lục 3 "B. Khung kế hoạch bài dạy": 1. Yêu cầu cần đạt · 2. Đồ dùng dạy học ·
     3. Các hoạt động dạy học chủ yếu, bảng GV/HS · 4. Điều chỉnh sau bài dạy).
Tài khoản giáo viên dùng miễn phí, không giới hạn số giáo án.
"""
from html import escape
import re
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

import config
from firebase_auth import CurrentUser, require_verified_user
from gemini_ai import AI_UNAVAILABLE, GeminiError, _rate_limit, generate, parse_json_loose
from gemini_ai import enabled as gemini_enabled
import vai
from vai import VaiError

VAI_SYSTEM = ("Bạn là giáo viên Việt Nam giàu kinh nghiệm soạn kế hoạch bài dạy. Chỉ trả về đúng một đối tượng JSON hợp lệ. "
              "Viết tiếng Việt có dấu trực tiếp (UTF-8), không dùng mã \\uXXXX, không thêm khoảng trắng hay tab vào tên khoá.")


def _vai_parse(text: str):
    try:
        data = parse_json_loose(text)
        if isinstance(data, str):  # VAI đôi khi bọc cả JSON trong một chuỗi
            data = parse_json_loose(data)
    except Exception:
        return None
    def valid_keys(value):
        if isinstance(value, dict):
            return all(re.fullmatch(r"[a-z_]+", k) and valid_keys(v) for k, v in value.items())
        if isinstance(value, list):
            return all(valid_keys(v) for v in value)
        return True

    return data if isinstance(data, dict) and valid_keys(data) else None


def vai_json(text: str):
    """Chấp nhận Unicode JSON hợp lệ và một số định dạng VAI bọc thừa dấu nháy."""
    # VAI hay thêm \" thừa: {\"title\": ...} hoặc "\"title\"" → sửa rồi đọc lại
    return _vai_parse(text) or _vai_parse(text.replace('"\\"', '"').replace('\\""', '"').replace('\\"', '"'))


ACTS_5512 = [
    "Hoạt động 1: Xác định vấn đề/nhiệm vụ học tập/Mở đầu",
    "Hoạt động 2: Hình thành kiến thức mới/giải quyết vấn đề/thực thi nhiệm vụ đặt ra từ Hoạt động 1",
    "Hoạt động 3: Luyện tập",
    "Hoạt động 4: Vận dụng",
]
STEPS_5512 = [
    ("assign", "Chuyển giao nhiệm vụ"),
    ("perform", "Thực hiện nhiệm vụ"),
    ("report", "Báo cáo, thảo luận"),
    ("conclude", "Kết luận, nhận định"),
]
ACTS_2345 = [
    "Hoạt động Mở đầu",
    "Hoạt động Hình thành kiến thức mới",
    "Hoạt động Luyện tập, thực hành",
    "Hoạt động Vận dụng, trải nghiệm",
]


class LessonBody(BaseModel):
    level: Literal["TieuHoc", "THCS", "THPT"]
    subject: str = Field(min_length=1, max_length=80)
    grade: str = Field(default="", max_length=20)       # lớp, ví dụ "6"
    topic: str = Field(default="", max_length=200)      # tên bài/chủ đề (để trống cho AI đặt)
    periods: int = Field(default=1, ge=1, le=6)         # số tiết
    minutes: int = Field(default=45, ge=15, le=300)
    materials: str = Field(default="", max_length=600)  # vật liệu tái chế / dự án STEAM
    objectives: str = Field(default="", max_length=1500)
    school: str = Field(default="", max_length=120)
    teacher: str = Field(default="", max_length=80)


# ---------------------------------------------------------------------------
# Prompt: chỉ xin nội dung, đúng khoá JSON
# ---------------------------------------------------------------------------
def build_prompt(b: LessonBody) -> str:
    head = (
        f"Bạn là giáo viên cốt cán. Soạn kế hoạch bài dạy môn {b.subject}"
        f"{' lớp ' + b.grade if b.grade else ''} ({b.level}), {b.periods} tiết ({b.minutes} phút).\n"
        f"Tên bài/chủ đề: {b.topic or 'tự đặt, ngắn gọn'}.\n"
        f"Bài học gắn với dự án STEAM từ vật liệu tái chế: {b.materials or 'chai nhựa, bìa carton'}.\n"
        f"Mục tiêu giáo viên mong muốn: {b.objectives or 'theo chương trình GDPT 2018'}.\n"
        "Viết tiếng Việt, cụ thể, đo được; mô tả hoạt động của GV và HS, không viết lời thoại.\n"
        "Luôn có lưu ý an toàn khi cắt, dùng keo và làm sạch vật liệu trước khi dùng.\n"
        "Chỉ trả về JSON đúng các khoá dưới đây, mỗi giá trị là chuỗi hoặc mảng chuỗi, không HTML.\n"
    )
    if b.level == "TieuHoc":
        return head + (
            '{"title": "", "requirements": {"specific": [], "general": [], "qualities": []},'
            ' "equipment": {"teacher": [], "student": []},'
            ' "activities": [  // đúng 4 phần tử theo thứ tự: Mở đầu; Hình thành kiến thức mới; Luyện tập, thực hành; Vận dụng, trải nghiệm\n'
            '   {"goal": "", "minutes": 5, "teacher": ["việc GV làm"], "student": ["việc HS làm"]}],'
            ' "adjustment": "gợi ý điều chỉnh sau bài dạy"}'
        )
    return head + (
        '{"title": "", "knowledge": [], "competence": {"general": [], "specific": []}, "qualities": [],'
        ' "equipment": {"teacher": [], "student": []},'
        ' "activities": [  // đúng 4 phần tử: Mở đầu; Hình thành kiến thức mới; Luyện tập; Vận dụng\n'
        '   {"name": "tên thể hiện kết quả hoạt động", "goal": "", "content": "", "product": "",'
        ' "assign": "", "perform": "", "report": "", "conclude": ""}]}'
    )


# ---------------------------------------------------------------------------
# Dựng HTML từ JSON (escape mọi chuỗi AI trả về)
# ---------------------------------------------------------------------------
def _txt(v) -> str:
    if isinstance(v, list):
        return "; ".join(str(x) for x in v if x)
    return "" if v is None else str(v)


def _ul(items) -> str:
    items = [str(x) for x in (items if isinstance(items, list) else [items]) if x]
    return "<ul>" + "".join(f"<li>{escape(x)}</li>" for x in items) + "</ul>" if items else "<p>…</p>"


def _acts(data: dict) -> list:
    acts = data.get("activities") if isinstance(data.get("activities"), list) else []
    return [(acts[i] if i < len(acts) and isinstance(acts[i], dict) else {}) for i in range(4)]


def _header(b: LessonBody, title: str) -> str:
    return (
        "<table class='lp-head'><tr>"
        f"<td><b>Trường:</b> {escape(b.school) or '…'}<br><b>Tổ:</b> …</td>"
        f"<td><b>Họ và tên giáo viên:</b><br>{escape(b.teacher) or '…'}</td></tr></table>"
        f"<h2 style='text-align:center'>TÊN BÀI DẠY: {escape(title.upper())}</h2>"
    )


def render_5512(b: LessonBody, d: dict) -> str:
    title = _txt(d.get("title")) or b.topic or b.subject
    comp = d.get("competence") or {}
    eq = d.get("equipment") or {}
    out = [
        _header(b, title),
        f"<p style='text-align:center'>Môn học/Hoạt động giáo dục: {escape(b.subject)}; lớp: {escape(b.grade) or '…'}<br>"
        f"Thời gian thực hiện: {b.periods} tiết</p>",
        "<h3>I. Mục tiêu</h3>",
        "<p><b>1. Kiến thức:</b></p>", _ul(d.get("knowledge")),
        "<p><b>2. Năng lực:</b></p>", "<p><i>Năng lực chung:</i></p>", _ul(comp.get("general")),
        "<p><i>Năng lực đặc thù:</i></p>", _ul(comp.get("specific")),
        "<p><b>3. Phẩm chất:</b></p>", _ul(d.get("qualities")),
        "<h3>II. Thiết bị dạy học và học liệu</h3>",
        "<p><b>1. Giáo viên:</b></p>", _ul(eq.get("teacher")),
        "<p><b>2. Học sinh:</b></p>", _ul(eq.get("student")),
        "<h3>III. Tiến trình dạy học</h3>",
    ]
    for i, (a, label) in enumerate(zip(_acts(d), ACTS_5512), 1):
        name = _txt(a.get("name"))
        out.append(f"<h4>{i}. {escape(label)}{' (' + escape(name) + ')' if name else ''}</h4>")
        out.append(f"<p><b>a) Mục tiêu:</b> {escape(_txt(a.get('goal')))}</p>")
        out.append(f"<p><b>b) Nội dung:</b> {escape(_txt(a.get('content')))}</p>")
        out.append(f"<p><b>c) Sản phẩm:</b> {escape(_txt(a.get('product')))}</p>")
        out.append("<p><b>d) Tổ chức thực hiện:</b></p><ul>")
        out += [f"<li><b>{s}:</b> {escape(_txt(a.get(k)))}</li>" for k, s in STEPS_5512]
        out.append("</ul>")
    return "".join(out)


def render_2345(b: LessonBody, d: dict) -> str:
    title = _txt(d.get("title")) or b.topic or b.subject
    req = d.get("requirements") or {}
    eq = d.get("equipment") or {}
    # Đúng "B. KHUNG KẾ HOẠCH BÀI DẠY" – Phụ lục 3, CV 2345/BGDĐT-GDTH (mục đánh số 1–4)
    out = [
        "<table class='lp-head'><tr>"
        f"<td><b>Trường:</b> {escape(b.school) or '…'}</td>"
        f"<td><b>Giáo viên:</b> {escape(b.teacher) or '…'}</td></tr></table>",
        "<h2 style='text-align:center'>KẾ HOẠCH BÀI DẠY</h2>",
        f"<p>Môn học/hoạt động giáo dục: {escape(b.subject)}; lớp: {escape(b.grade) or '…'}<br>"
        f"Tên bài học: <b>{escape(title)}</b>; số tiết: {b.periods}<br>"
        "Thời gian thực hiện: ngày … tháng … năm …</p>",
        "<h3>1. Yêu cầu cần đạt:</h3>",
        "<p><b>a) Năng lực đặc thù:</b></p>", _ul(req.get("specific")),
        "<p><b>b) Năng lực chung:</b></p>", _ul(req.get("general")),
        "<p><b>c) Phẩm chất:</b></p>", _ul(req.get("qualities")),
        "<h3>2. Đồ dùng dạy học:</h3>",
        "<p><b>a) Giáo viên:</b></p>", _ul(eq.get("teacher")),
        "<p><b>b) Học sinh:</b></p>", _ul(eq.get("student")),
        "<h3>3. Các hoạt động dạy học chủ yếu:</h3>",
        "<table class='lp-table' border='1' cellpadding='6' style='border-collapse:collapse;width:100%'>"
        "<tr><th style='width:50%'>Hoạt động của giáo viên</th><th>Hoạt động của học sinh</th></tr>",
    ]
    for i, (a, label) in enumerate(zip(_acts(d), ACTS_2345), 1):
        mins = a.get("minutes")
        when = f" ({int(mins)} phút)" if isinstance(mins, (int, float)) and mins > 0 else ""
        out.append(f"<tr><td colspan='2'><b>{label}{when}</b><br><i>Mục tiêu: {escape(_txt(a.get('goal')))}</i></td></tr>")
        out.append(f"<tr><td>{_ul(a.get('teacher'))}</td><td>{_ul(a.get('student'))}</td></tr>")
    out.append("</table>")
    out.append("<h3>4. Điều chỉnh sau bài dạy (nếu có):</h3>")
    out.append(f"<p>{escape(_txt(d.get('adjustment'))) or '……………………………………'}</p>")
    return "".join(out)


def render(b: LessonBody, data: dict) -> dict:
    html = render_2345(b, data) if b.level == "TieuHoc" else render_5512(b, data)
    return {"title": _txt(data.get("title")) or b.topic or b.subject, "html": html,
            "standard": "2345/BGDĐT-GDTH" if b.level == "TieuHoc" else "5512/BGDĐT-GDTrH"}


# ---------------------------------------------------------------------------
# Hạn mức tháng cho tài khoản giáo viên miễn phí
# ---------------------------------------------------------------------------
router = APIRouter(prefix="/api/ai", tags=["ai"])


@router.post("/lesson")
def api_lesson(body: LessonBody, user: CurrentUser = Depends(require_verified_user)):
    _rate_limit(user.uid)  # giáo viên dùng miễn phí, không giới hạn số giáo án; chỉ chặn spam theo giờ
    try:
        data, engine = ask_ai(build_prompt(body))
    except (GeminiError, VaiError) as e:
        raise HTTPException(502, AI_UNAVAILABLE) from e
    return {**render(body, data), "engine": engine}


def ask_ai(prompt: str):
    """Ưu tiên VAI (hiểu tiếng Việt tốt); VAI lỗi hoặc chưa cấu hình thì dùng Gemini."""
    if vai.enabled():
        try:
            data = vai_json(vai.chat(prompt, system=VAI_SYSTEM, json_mode=True, timeout=70))
            if data is not None:
                return data, "vai"
            print("[lesson] VAI trả về JSON hỏng, chuyển sang Gemini")
            if not gemini_enabled():
                raise VaiError("VAI trả về sai định dạng")
        except VaiError as e:
            print(f"[lesson] VAI lỗi: {e}, chuyển sang Gemini")
            if not gemini_enabled():
                raise
    text = generate([{"text": prompt}], config.GEMINI_LESSON_MODEL, json_mode=True, timeout=85, max_output_tokens=12_000)
    data = parse_json_loose(text)
    if not isinstance(data, dict):
        raise GeminiError("AI trả về sai định dạng")
    return data, "gemini"


# ---------- Bổ sung cho giáo án (rubric / câu hỏi / an toàn / phân hoá) ----------
EXTRAS = {
    "rubric": ("Bảng tiêu chí đánh giá sản phẩm",
               'JSON {"rows": [{"criterion": tiêu chí, "good": mức Tốt, "pass": mức Đạt, "retry": mức Cần cố gắng}]} gồm 4-5 tiêu chí '
               "(an toàn, kỹ thuật, sáng tạo/thẩm mỹ, giải thích khoa học, hợp tác)."),
    "questions": ("Câu hỏi gợi mở theo mức độ",
                  'JSON {"groups": [{"level": "Nhận biết"|"Thông hiểu"|"Vận dụng", "items": [3 câu hỏi]}]}.'),
    "safety": ("Phiếu an toàn khi thực hành",
               'JSON {"items": [5-7 lưu ý an toàn ngắn gọn cho học sinh, gắn với vật liệu và dụng cụ của bài]}.'),
    "differentiate": ("Gợi ý phân hoá học sinh",
                      'JSON {"groups": [{"level": "Học sinh cần hỗ trợ"|"Học sinh đại trà"|"Học sinh khá giỏi", "items": [2-3 gợi ý nhiệm vụ]}]}.'),
}


class ExtraBody(BaseModel):
    kind: Literal["rubric", "questions", "safety", "differentiate"]
    lesson: LessonBody


def render_extra(kind: str, d: dict) -> str:
    def items(value, limit):
        return value[:limit] if isinstance(value, list) else []

    title = EXTRAS[kind][0]
    out = [f"<h3>{escape(title)}</h3>"]
    if kind == "rubric":
        out.append("<table class='lp-table' border='1' cellpadding='6' style='border-collapse:collapse;width:100%'>"
                   "<tr><th>Tiêu chí</th><th>Tốt</th><th>Đạt</th><th>Cần cố gắng</th></tr>")
        for r in items(d.get("rows"), 6):
            if isinstance(r, dict):
                out.append("<tr>" + "".join(f"<td>{escape(_txt(r.get(k)))}</td>" for k in ("criterion", "good", "pass", "retry")) + "</tr>")
        out.append("</table>")
    elif kind == "safety":
        out.append(_ul(items(d.get("items"), 8)))
    else:
        for g in items(d.get("groups"), 4):
            if isinstance(g, dict):
                out.append(f"<p><b>{escape(_txt(g.get('level')))}</b></p>")
                out.append(_ul(items(g.get("items"), 4)))
    return "".join(out)


@router.post("/lesson/extra")
def api_lesson_extra(body: ExtraBody, user: CurrentUser = Depends(require_verified_user)):
    _rate_limit(user.uid)
    b = body.lesson
    prompt = (f"Bài dạy STEAM tái chế: môn {b.subject}, lớp {b.grade or '?'} ({b.level}), chủ đề: {b.topic or 'tự chọn'}. "
              f"Vật liệu: {b.materials or 'vật liệu tái chế'}. Hãy soạn {EXTRAS[body.kind][0].lower()}. "
              f"Trả về {EXTRAS[body.kind][1]} Viết tiếng Việt ngắn gọn, phù hợp lứa tuổi.")
    try:
        data, engine = ask_ai(prompt)
    except (GeminiError, VaiError) as e:
        raise HTTPException(502, AI_UNAVAILABLE) from e
    return {"html": render_extra(body.kind, data), "engine": engine}
