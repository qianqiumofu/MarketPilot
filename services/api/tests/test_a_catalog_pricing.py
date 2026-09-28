from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_catalog_and_price_suggestion():
    products = client.get("/api/products", params={"category_id": "leafy_vegetable", "max_price": 20})
    assert products.status_code == 200
    assert len(products.json()) >= 2
    response = client.post("/api/pricing/suggest", json={"product_id": "p001", "purchase_price": 5.8, "market_price": 7.2})
    assert response.status_code == 200
    assert response.json()["suggested_price"] > 0