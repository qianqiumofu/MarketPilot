from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_mock_vision_and_placement():
    vision = client.post("/api/vision/recognize", files={"image": ("apple.jpg", b"fake", "image/jpeg")})
    assert vision.status_code == 200
    assert vision.json()["category_id"] == "fruit"
    placement = client.post("/api/placement/suggest", json={"category_id": "fruit"})
    assert placement.status_code == 200
    assert placement.json()["zone_id"] == "fruit-zone"