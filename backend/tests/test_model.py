import os
from io import BytesIO

import pytest
from PIL import Image

import config
import detect


@pytest.mark.skipif(os.getenv("RUN_MODEL_TEST") != "1", reason="Cần Torch và trọng số YOLO")
def test_predict_with_repository_checkpoint(client, monkeypatch):
    monkeypatch.setattr(config, "GEMINI_API_KEY", "")
    img = BytesIO()
    Image.new("RGB", (320, 320), "white").save(img, "PNG")

    response = client.post("/predict", files={"file": ("smoke.png", img.getvalue(), "image/png")})
    assert response.status_code == 200, response.text
    result = response.json()
    assert result["image"].startswith("data:image/jpeg;base64,")
    assert isinstance(result["detections"], list)
    assert set(detect.get_model().names.values()) <= set(detect.DISPLAY_LABELS_VI)
