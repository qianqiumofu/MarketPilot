from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_agent_parses_category_and_budget():
    response = client.post("/api/agent/chat", json={"message": "推荐几种20元以内的绿叶蔬菜"})
    assert response.status_code == 200
    body = response.json()
    assert body["parsed_filters"]["category_id"] == "leafy_vegetable"
    assert body["parsed_filters"]["max_price"] == 20
    assert len(body["items"]) >= 1