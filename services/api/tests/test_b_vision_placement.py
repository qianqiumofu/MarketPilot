from fastapi.testclient import TestClient
from app.main import app
from app.providers.ai.vision_provider import MockVisionProvider, VisionProvider

client = TestClient(app)

def test_b_provider_has_explicit_boundary():
    assert isinstance(MockVisionProvider(), VisionProvider)


def test_b_recognizes_for_both_clients_and_suggests_placement():
    vision = client.post("/api/vision/recognize", files={"image": ("apple.jpg", b"fake", "image/jpeg")})
    assert vision.status_code == 200
    assert vision.json()["category_id"] == "fruit"
    assert "suggested_route_stops" not in vision.json()
    placement = client.post("/api/placement/suggest", json={"category_id": "fruit"})
    assert placement.status_code == 200
    assert placement.json()["zone_id"] == "fruit-zone"


def test_b_rejects_non_image_uploads():
    response = client.post("/api/vision/recognize", files={"image": ("note.txt", b"text", "text/plain")})
    assert response.status_code == 415