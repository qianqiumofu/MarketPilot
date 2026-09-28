from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_route_contains_requested_zones():
    response = client.post("/api/navigation/route", json={"start_zone_id": "entrance", "target_zone_ids": ["aquatic-zone", "vegetable-zone"]})
    assert response.status_code == 200
    assert response.json()["stops"][0] == "entrance"
    assert set(response.json()["stops"][1:]) == {"aquatic-zone", "vegetable-zone"}