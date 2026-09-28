from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_c_agent_parses_category_and_budget():
    response = client.post("/api/agent/chat", json={"message": "推荐几种20元以内的绿叶蔬菜"})
    assert response.status_code == 200
    body = response.json()
    assert body["parsed_filters"]["category_id"] == "leafy_vegetable"
    assert body["parsed_filters"]["max_price"] == 20
    assert len(body["items"]) >= 1


def test_c_consumes_vision_result_without_raw_image():
    response = client.post("/api/recommendations/by-vision", json={
        "vision": {"product_name": "鲈鱼", "category_id": "fish", "confidence": 0.92, "alternatives": [], "provider": "mock"},
        "max_price": 30
    })
    assert response.status_code == 200
    assert response.json()[0]["product"]["category_id"] == "fish"