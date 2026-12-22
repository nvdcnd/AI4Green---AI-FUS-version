"""
Greenie theo 16 nhóm tính cách (dựa trên MBTI – mang tính giải trí):
  1) 12 câu hỏi trắc nghiệm
  2) 16 phiên bản Greenie & quà tặng lần đầu
  3) Chấm điểm, lưu Firestore và API /api/personality/*
"""
from dataclasses import dataclass, field
from typing import Dict, List, Tuple

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

import economy
from firebase_auth import CurrentUser, get_db, profile_defaults, require_user

AXES: Tuple[Tuple[str, str], ...] = (("E", "I"), ("S", "N"), ("T", "F"), ("J", "P"))


# ---------------------------------------------------------------------------
# 1) BỘ CÂU HỎI (3 câu mỗi trục)
# ---------------------------------------------------------------------------
@dataclass(frozen=True)
class Question:
    id: str
    axis: str
    text: str
    options: Tuple[Tuple[str, str], Tuple[str, str]]


QUESTIONS: List[Question] = [
    Question("q1", "EI", "Lớp tổ chức ngày hội tái chế, bạn sẽ…",
             (("Rủ cả nhóm cùng làm, càng đông càng vui", "E"), ("Nhận một phần việc và làm thật kỹ một mình", "I"))),
    Question("q2", "EI", "Sau một buổi dọn rác ở công viên, bạn nạp lại năng lượng bằng cách…",
             (("Đi ăn cùng mọi người và kể chuyện rôm rả", "E"), ("Về nhà nghỉ ngơi, nghe nhạc yên tĩnh", "I"))),
    Question("q3", "EI", "Khi có ý tưởng tái chế mới, bạn thường…",
             (("Kể ngay cho bạn bè để cùng bàn", "E"), ("Ghi vào sổ, nghĩ kỹ rồi mới chia sẻ", "I"))),

    Question("q4", "SN", "Nhìn thấy một chai nhựa cũ, điều đầu tiên bạn nghĩ đến là…",
             (("Nó làm bằng nhựa gì, có tái chế được không", "S"), ("Nó có thể biến thành thứ gì thật độc đáo", "N"))),
    Question("q5", "SN", "Khi làm theo hướng dẫn tái chế, bạn thích…",
             (("Có từng bước rõ ràng, số đo cụ thể", "S"), ("Chỉ cần ý tưởng chính, còn lại tự sáng tạo", "N"))),
    Question("q6", "SN", "Bạn hứng thú hơn với…",
             (("Mẹo tiết kiệm rác dùng được ngay hôm nay", "S"), ("Viễn cảnh một thành phố không rác trong tương lai", "N"))),

    Question("q7", "TF", "Chọn dự án tái chế cho nhóm, bạn dựa vào…",
             (("Chi phí, thời gian và độ khả thi", "T"), ("Điều gì khiến cả nhóm hào hứng nhất", "F"))),
    Question("q8", "TF", "Một bạn làm sai cách phân loại rác, bạn sẽ…",
             (("Chỉ ra đúng chỗ sai để bạn ấy sửa", "T"), ("Nhẹ nhàng làm mẫu để bạn ấy không ngại", "F"))),
    Question("q9", "TF", "Điều khiến bạn muốn bảo vệ môi trường nhất là…",
             (("Số liệu ô nhiễm khiến bạn thấy cần hành động", "T"), ("Hình ảnh động vật, con người bị ảnh hưởng", "F"))),

    Question("q10", "JP", "Trước khi bắt tay làm sản phẩm tái chế, bạn…",
             (("Lên kế hoạch, chuẩn bị đủ vật liệu", "J"), ("Cứ bắt đầu rồi tính tiếp khi làm", "P"))),
    Question("q11", "JP", "Góc học tập của bạn thường…",
             (("Gọn gàng, mỗi thứ một chỗ", "J"), ("Hơi bừa nhưng bạn biết mọi thứ ở đâu", "P"))),
    Question("q12", "JP", "Đến hạn nộp dự án, bạn thường…",
             (("Xong sớm và còn thời gian kiểm tra lại", "J"), ("Bùng nổ ý tưởng vào phút chót", "P"))),
]

QUESTION_BY_ID: Dict[str, Question] = {q.id: q for q in QUESTIONS}


# ---------------------------------------------------------------------------
# 2) 16 PHIÊN BẢN GREENIE
# ---------------------------------------------------------------------------
GROUPS = {
    "analyst":  {"name": "Nhà phân tích", "color": "#7c3aed"},
    "diplomat": {"name": "Nhà ngoại giao", "color": "#059669"},
    "sentinel": {"name": "Người bảo hộ", "color": "#0284c7"},
    "explorer": {"name": "Nhà thám hiểm", "color": "#d97706"},
}


@dataclass(frozen=True)
class Persona:
    code: str
    name: str
    group: str
    tagline: str
    description: str
    strengths: Tuple[str, ...]
    eco_style: str
    tip: str
    signature_item: str
    look: Dict[str, str] = field(default_factory=dict)


def _p(code, name, group, tagline, description, strengths, eco_style, tip, signature_item, **look):
    return Persona(code, name, group, tagline, description, tuple(strengths), eco_style, tip, signature_item, look)


PERSONAS: Dict[str, Persona] = {p.code: p for p in [
    # --- Nhà phân tích ---
    _p("INTJ", "Kiến trúc sư Xanh", "analyst", "Mọi chai nhựa đều có một bản thiết kế",
       "Bạn nhìn vấn đề rác thải như một bài toán hệ thống và thích tìm lời giải lâu dài.",
       ["Tư duy chiến lược", "Độc lập", "Kiên định mục tiêu"],
       "Thiết kế quy trình phân loại rác cho cả lớp", "Thử lập bảng theo dõi lượng rác tái chế mỗi tuần.",
       "expression:cool", skin="ocean", expression="cool", eyewear="monocle", hat="none", accessory="none"),
    _p("INTP", "Nhà phát minh Tò mò", "analyst", "Nếu ghép cái này với cái kia thì sao nhỉ?",
       "Bạn mê tìm hiểu vật liệu hoạt động thế nào và luôn có những thử nghiệm bất ngờ.",
       ["Tò mò", "Logic", "Sáng tạo kỹ thuật"],
       "Chế tạo đồ dùng có cơ chế: xe bóng bay, bình tưới tự động", "Ghi lại mỗi thử nghiệm để biết cách nào hiệu quả nhất.",
       "hat:headphones", skin="mint", expression="surprised", eyewear="round", hat="headphones", accessory="none"),
    _p("ENTJ", "Thủ lĩnh Hành tinh", "analyst", "Dẫn đầu chiến dịch, về đích trước hạn",
       "Bạn thích đặt mục tiêu lớn và kéo cả đội cùng hành động thật nhanh, thật gọn.",
       ["Quyết đoán", "Tổ chức giỏi", "Truyền động lực"],
       "Chỉ huy chiến dịch thu gom rác của khối lớp", "Chia đội theo từng loại vật liệu để thu gom nhanh hơn.",
       "accessory:medal", skin="classic", expression="cool", eyewear="sunglasses", hat="crown", accessory="medal"),
    _p("ENTP", "Nhà sáng chế Táo bạo", "analyst", "Quy tắc sinh ra để được sáng tạo lại",
       "Bạn tràn đầy ý tưởng lạ và thích thử thách những cách làm quen thuộc.",
       ["Nhanh trí", "Linh hoạt", "Thích tranh luận"],
       "Biến rác thành đồ chơi, mô hình độc lạ", "Mỗi tuần thử biến một món rác thành một món đồ chưa ai làm.",
       "expression:starry", skin="sunset", expression="starry", eyewear="visor", hat="none", accessory="none"),
    # --- Nhà ngoại giao ---
    _p("INFJ", "Người gieo mầm", "diplomat", "Một hạt mầm nhỏ, một khu rừng lớn",
       "Bạn sống có lý tưởng, lặng lẽ tạo thay đổi và truyền cảm hứng bằng chính việc làm.",
       ["Thấu hiểu", "Có tầm nhìn", "Bền bỉ"],
       "Làm chậu cây, vườn mini từ vật liệu tái chế", "Tặng chậu cây tái chế cho bạn bè để lan toả thói quen xanh.",
       "hat:sprout", skin="mint", expression="happy", eyewear="round", hat="sprout", accessory="none"),
    _p("INFP", "Thi sĩ Thiên nhiên", "diplomat", "Rác cũng có thể kể chuyện",
       "Bạn nhạy cảm với cái đẹp và muốn mỗi sản phẩm đều mang một câu chuyện riêng.",
       ["Giàu cảm xúc", "Sáng tạo nghệ thuật", "Tử tế"],
       "Trang trí, làm quà handmade từ giấy và vải cũ", "Viết một tấm thiệp kể câu chuyện của món đồ tái chế bạn làm.",
       "expression:love", skin="sakura", expression="love", eyewear="hearts", hat="none", accessory="none"),
    _p("ENFJ", "Người truyền lửa", "diplomat", "Cùng nhau, việc nhỏ hoá việc lớn",
       "Bạn là người khơi gợi tinh thần, giúp mọi người tin rằng ai cũng góp được một phần.",
       ["Truyền cảm hứng", "Giao tiếp tốt", "Quan tâm người khác"],
       "Tổ chức buổi hướng dẫn tái chế cho các bạn nhỏ", "Chia sẻ dự án lên Cộng đồng để rủ thêm bạn mới tham gia.",
       "accessory:flag", skin="classic", expression="laugh", eyewear="round", hat="none", accessory="flag"),
    _p("ENFP", "Ngọn gió Sáng tạo", "diplomat", "Hôm nay tái chế gì cho vui nhỉ?",
       "Bạn hào hứng, nhiều năng lượng và biến mọi việc tái chế thành một cuộc phiêu lưu.",
       ["Nhiệt huyết", "Nhiều ý tưởng", "Dễ kết bạn"],
       "Làm đạo cụ, trang phục cho lễ hội từ đồ cũ", "Rủ một người bạn mới cùng làm dự án tiếp theo.",
       "hat:party", skin="sunset", expression="wink", eyewear="hearts", hat="party", accessory="none"),
    # --- Người bảo hộ ---
    _p("ISTJ", "Người giữ nhịp Phân loại", "sentinel", "Đúng thùng, đúng loại, đúng lúc",
       "Bạn đáng tin cậy, làm việc cẩn thận và luôn giữ thói quen tốt một cách đều đặn.",
       ["Cẩn thận", "Có trách nhiệm", "Kiên trì"],
       "Làm hộp, kệ phân loại đồ dùng học tập", "Dán nhãn cho thùng rác ở nhà để cả gia đình phân loại đúng.",
       "hat:gradcap", skin="classic", expression="happy", eyewear="round", hat="gradcap", accessory="none"),
    _p("ISFJ", "Người bảo vệ Ân cần", "sentinel", "Giữ gìn từng món đồ, chăm sóc từng người",
       "Bạn chu đáo, nhớ những chi tiết nhỏ và thích làm đồ hữu ích cho người thân.",
       ["Chu đáo", "Tận tuỵ", "Kiên nhẫn"],
       "Làm đồ dùng gia đình: hộp đựng, móc treo, giỏ", "Sửa và tái sử dụng đồ cũ trước khi nghĩ tới mua mới.",
       "accessory:scarf", skin="mint", expression="happy", eyewear="round", hat="beanie", accessory="scarf"),
    _p("ESTJ", "Đội trưởng Ngăn nắp", "sentinel", "Kế hoạch rõ ràng, kết quả rõ ràng",
       "Bạn giỏi tổ chức, phân công và giúp mọi việc chạy đúng tiến độ.",
       ["Quản lý tốt", "Thực tế", "Thẳng thắn"],
       "Điều phối góc tái chế của lớp", "Lập lịch trực nhật tái chế và theo dõi kết quả mỗi tuần.",
       "accessory:bowtie", skin="classic", expression="cool", eyewear="round", hat="none", accessory="bowtie"),
    _p("ESFJ", "Người kết nối Cộng đồng", "sentinel", "Không ai bị bỏ lại phía sau",
       "Bạn ấm áp, hoà đồng và luôn muốn cả tập thể cùng vui, cùng tham gia.",
       ["Hoà đồng", "Hay giúp đỡ", "Gắn kết tập thể"],
       "Làm quà tái chế cho thầy cô, bạn bè", "Tổ chức góc trao đổi đồ cũ trong lớp.",
       "hat:beanie", skin="sakura", expression="laugh", eyewear="round", hat="beanie", accessory="none"),
    # --- Nhà thám hiểm ---
    _p("ISTP", "Thợ thủ công Tái chế", "explorer", "Đưa tôi dụng cụ, tôi sửa được hết",
       "Bạn khéo tay, bình tĩnh và thích tháo lắp để hiểu mọi thứ vận hành ra sao.",
       ["Khéo tay", "Giải quyết vấn đề", "Bình tĩnh"],
       "Sửa đồ hỏng, chế dụng cụ từ linh kiện cũ", "Thử tháo một món đồ hỏng để tận dụng lại linh kiện.",
       "eyewear:sunglasses", skin="ocean", expression="cool", eyewear="sunglasses", hat="none", accessory="none"),
    _p("ISFP", "Nghệ sĩ Phế liệu", "explorer", "Vẻ đẹp ẩn trong đồ bỏ đi",
       "Bạn có gu thẩm mỹ riêng, thích tự tay tạo ra những món đồ xinh xắn, độc bản.",
       ["Thẩm mỹ tốt", "Tinh tế", "Sống tự do"],
       "Vẽ, trang trí lọ, chai thành đồ decor", "Chọn một bảng màu riêng cho bộ sưu tập đồ tái chế của bạn.",
       "skin:mint", skin="mint", expression="wink", eyewear="none", hat="strawhat", accessory="none"),
    _p("ESTP", "Nhà thám hiểm Năng động", "explorer", "Hành động trước, chiến thắng sau",
       "Bạn nhanh nhẹn, thích thử thách thực tế và học tốt nhất khi được bắt tay làm.",
       ["Nhanh nhẹn", "Dám thử", "Thực tế"],
       "Thử thách tái chế tính giờ, thi đấu theo đội", "Đặt mục tiêu hoàn thành một dự án trong 30 phút.",
       "hat:strawhat", skin="sunset", expression="laugh", eyewear="sunglasses", hat="strawhat", accessory="none"),
    _p("ESFP", "Ngôi sao Xanh", "explorer", "Sân khấu là hành tinh của chúng ta",
       "Bạn vui tươi, thích được thể hiện và khiến việc sống xanh trở nên thật cuốn hút.",
       ["Vui vẻ", "Tự tin", "Lan toả năng lượng"],
       "Làm video, trình diễn thời trang tái chế", "Quay một clip ngắn khoe sản phẩm tái chế của bạn.",
       "skin:sunset", skin="sunset", expression="laugh", eyewear="hearts", hat="party", accessory="none"),
]}


class QuizError(Exception):
    pass


# ---------------------------------------------------------------------------
# 3) CHẤM ĐIỂM, LƯU FIRESTORE & ENDPOINTS HTTP
# ---------------------------------------------------------------------------
def score(answers: Dict[str, int]) -> Tuple[str, Dict[str, int]]:
    if set(answers) != set(QUESTION_BY_ID):
        raise QuizError("Bạn cần trả lời đủ tất cả câu hỏi.")
    tally = {pole: 0 for pair in AXES for pole in pair}
    for qid, choice in answers.items():
        if choice not in (0, 1):
            raise QuizError("Lựa chọn không hợp lệ.")
        tally[QUESTION_BY_ID[qid].options[choice][1]] += 1
    code = ""
    percent = {}
    for a, b in AXES:
        total = tally[a] + tally[b]
        code += a if tally[a] >= tally[b] else b
        percent[a] = round(100 * tally[a] / total) if total else 50
    return code, percent


def wearable_look(user: dict, persona: Persona, extra_owned=()) -> dict:
    owned = economy.owned_items(user) | set(extra_owned)
    look = economy.current_look(user)
    for slot, key in persona.look.items():
        if f"{slot}:{key}" in owned:
            look[slot] = key
    return look


def result_updates(user: dict, code: str, percent: Dict[str, int], apply_look: bool, now) -> Tuple[dict, bool]:
    persona = PERSONAS[code]
    updates: dict = {"personality": {"type": code, "percent": percent, "updatedAt": now}}
    gifted = False
    owned = set(user.get("ownedItems") or [])
    if not user.get("personalityGiftClaimed"):
        updates["personalityGiftClaimed"] = True
        if persona.signature_item not in economy.owned_items(user):
            owned.add(persona.signature_item)
            updates["ownedItems"] = sorted(owned)
            gifted = True
    if apply_look:
        updates["mascot"] = wearable_look({**user, "ownedItems": sorted(owned)}, persona)
    return updates, gifted


def persona_json(p: Persona) -> dict:
    item = economy.CATALOG_BY_ID[p.signature_item]
    return {
        "code": p.code, "name": p.name, "group": p.group, "group_name": GROUPS[p.group]["name"],
        "color": GROUPS[p.group]["color"], "tagline": p.tagline, "description": p.description,
        "strengths": list(p.strengths), "eco_style": p.eco_style, "tip": p.tip,
        "signature_item": {"id": item.id, "name": item.name, "rarity": item.rarity},
        "look": dict(p.look),
    }


def quiz_json() -> dict:
    return {
        "disclaimer": "Trắc nghiệm mang tính giải trí, lấy cảm hứng từ mô hình MBTI.",
        "questions": [
            {"id": q.id, "axis": q.axis, "text": q.text, "options": [{"text": t} for t, _ in q.options]}
            for q in QUESTIONS
        ],
        "groups": GROUPS,
        "personas": {code: persona_json(p) for code, p in PERSONAS.items()},
    }


def save_personality(user: CurrentUser, answers: Dict[str, int], apply_look: bool) -> dict:
    from firebase_admin import firestore

    code, percent = score(answers)
    db = get_db()
    user_ref = db.collection("users").document(user.uid)

    @firestore.transactional
    def run(txn):
        snap = user_ref.get(transaction=txn)
        data = snap.to_dict() or {}
        updates, gifted = result_updates(data, code, percent, apply_look, firestore.SERVER_TIMESTAMP)
        if not snap.exists:
            updates = {**profile_defaults(user), **updates}
        txn.set(user_ref, updates, merge=True)
        merged = {**data, **updates, "personality": {"type": code, "percent": percent}}
        return {"type": code, "gifted": gifted, "state": economy.public_state(merged)}

    try:
        return run(db.transaction(max_attempts=economy.MAX_TXN_ATTEMPTS))
    except ValueError:
        raise economy.ShopError("Hệ thống đang bận, bạn thử lại sau giây lát nhé.")


router = APIRouter(prefix="/api/personality", tags=["personality"])


@router.get("/quiz")
def api_quiz():
    return quiz_json()


class ResultBody(BaseModel):
    answers: Dict[str, int]
    apply_look: bool = True


@router.post("/result")
def api_result(body: ResultBody, user: CurrentUser = Depends(require_user)):
    try:
        out = save_personality(user, body.answers, body.apply_look)
    except (QuizError, economy.ShopError) as e:
        raise HTTPException(400, str(e))
    out["persona"] = persona_json(PERSONAS[out["type"]])
    return out
