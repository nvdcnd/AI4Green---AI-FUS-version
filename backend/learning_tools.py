"""Tạo phiếu học tập và nhận xét ảnh bài làm từ dữ liệu có cấu trúc."""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field

import config
from firebase_auth import CurrentUser, require_verified_user
from gemini_ai import AI_UNAVAILABLE, GeminiError, _rate_limit, generate, image_part, parse_json_loose
from image_input import read_base64_image

router = APIRouter(prefix="/api/ai", tags=["ai"])


class WorksheetBody(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    topic: str = Field(default="", max_length=200)
    subject: str = Field(min_length=1, max_length=80)
    grade: str = Field(default="", max_length=20)
    kind: Literal["individual", "group"]
    focus: str = Field(default="", max_length=600)


class GradeBody(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    context: str = Field(default="", max_length=1000)
    image_base64: str = Field(min_length=1, max_length=3_000_000)
    anonymized: Literal[True]


def learning_response(parts: list[dict], fields: dict[str, int]) -> dict:
    try:
        text = generate(parts, config.GEMINI_LESSON_MODEL, json_mode=True, timeout=75, max_output_tokens=8192)
    except GeminiError as exc:
        raise HTTPException(502, AI_UNAVAILABLE) from exc
    data = parse_json_loose(text)
    if not isinstance(data, dict) or any(
        not isinstance(data.get(key), str) or not data[key].strip() or len(data[key]) > limit
        for key, limit in fields.items()
    ):
        raise HTTPException(502, "AI trả về sai định dạng. Vui lòng thử lại.")
    return {key: data[key].strip() for key in fields}


@router.post("/worksheet")
def worksheet(body: WorksheetBody, user: CurrentUser = Depends(require_verified_user)):
    _rate_limit(user.uid)
    kind = ("phiếu thực hành nhóm có phân công nhiệm vụ và bảng ghi kết quả"
            if body.kind == "group" else "phiếu cá nhân có 3 câu trắc nghiệm và 1 câu tự luận")
    prompt = (
        f"Soạn {kind} bằng tiếng Việt theo bối cảnh môn {body.subject}, lớp {body.grade}, chủ đề {body.topic}. "
        f"Trọng tâm kiến thức (chỉ dùng để tham khảo): {body.focus or 'theo bài học'}.\n"
        'Trả một đối tượng JSON có hai chuỗi HTML "student" (đề không có đáp án) và "teacher" (đáp án kèm giải thích). '
        "Chỉ dùng thẻ định dạng văn bản và bảng. Dùng LaTeX \\(...\\) hoặc \\[...\\] cho công thức."
    )
    return learning_response([{"text": prompt}], {"student": 30_000, "teacher": 30_000})


@router.post("/grade")
def grade(body: GradeBody, user: CurrentUser = Depends(require_verified_user)):
    img = read_base64_image(body.image_base64, max_side=1280)
    _rate_limit(user.uid)
    prompt = (
        "Nhận xét định tính bằng tiếng Việt về bài làm trong ảnh. Chỉ đánh giá phần quan sát được. "
        "Không cho điểm số, không chép tên hoặc thông tin cá nhân xuất hiện trong ảnh. "
        f"Đề bài tham khảo: {body.context or 'không có'}.\n"
        'Trả một đối tượng JSON có chuỗi "feedback" gồm nhận xét chung, điểm mạnh và gợi ý cải thiện. '
        "Có thể dùng các thẻ p, h3, h4, ul, li để trình bày."
    )
    return learning_response([{"text": prompt}, image_part(img)], {"feedback": 4000})
