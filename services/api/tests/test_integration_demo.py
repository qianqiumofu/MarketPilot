import os
import subprocess
import sys
from pathlib import Path
from types import SimpleNamespace
import pytest

from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def product_payload(**changes):
    return dict(name="联调苹果", category_id="fruit", current_price=7.2, unit="元/斤", stock=8,
                zone_id="fruit-zone", shelf_id="shelf-f01", **changes)


def test_invalid_location_is_rejected():
    payload = product_payload()
    payload["shelf_id"] = "shelf-v03"
    assert client.post("/api/products", json=payload).status_code == 422


def test_write_search_stock_and_restart():
    created = client.post("/api/products", json=product_payload()).json()
    assert "id" in created
    found = client.get("/api/shopper/products", params={"query": "联调苹果"}).json()
    assert created["id"] in [p["id"] for p in found["products"]]
    assert client.patch(f"/api/products/{created['id']}", json={"current_price": 8.1, "stock": 0}).status_code == 200
    assert not client.get("/api/shopper/products", params={"query": "联调苹果"}).json()["products"]
    history = client.get(f"/api/products/{created['id']}/price-history").json()
    assert history[-1]["price"] == 8.1
    script = "from app.data import load_products; import sys; p=next(p for p in load_products() if p.id==sys.argv[1]); assert p.stock==0 and p.current_price==8.1"
    env = dict(os.environ, PYTHONPATH=str(Path(__file__).resolve().parents[1]))
    subprocess.run([sys.executable, "-c", script, created["id"]], env=env, check=True, capture_output=True)


def test_budget_clarification_preserves_category():
    first = client.post("/api/shopper/chat", json={"message": "预算20元买鱼", "filters": {}}).json()
    assert first["keepResults"] and first["filters"]["category"] == "鱼类"
    second = client.post("/api/shopper/chat", json={"message": "每斤20元以内", "filters": first["filters"]}).json()
    assert second["products"] and all(p["category"] == "鱼类" for p in second["products"])


def test_canonical_multiturn_and_relaxation():
    first = client.post("/api/agent/chat", json={"message": "推荐绿叶蔬菜"}).json()
    assert first["needs_clarification"]
    second = client.post("/api/agent/chat", json={"message": "6元以内", "conversation_id": first["parsed_filters"]["conversation_id"]}).json()
    assert second["items"] and second["parsed_filters"]["category_id"] == "leafy_vegetable"
    relaxed = client.post("/api/shopper/chat", json={"message": "每斤4元以内的绿叶蔬菜"}).json()
    assert relaxed["fallback_hint"] and relaxed["products"]


def test_routes_use_corridors_and_allow_multiple_zones():
    config = client.get("/api/shopper/config").json()
    route = client.get("/api/shopper/route-multi", params={"from": "entrance", "zones": "fruit-zone,aquatic-zone"}).json()
    assert set(route["zones"]) == {"fruit-zone", "aquatic-zone"}
    for a, b in zip(route["points"], route["points"][1:]):
        assert any({a["id"], b["id"]} == set(edge) for edge in config["edges"])
    assert client.get("/api/shopper/route", params={"zone": "invalid"}).status_code == 422


def test_patch_null_cannot_corrupt_catalog():
    assert client.patch("/api/products/p001", json={"stock": None}).status_code == 422


def test_initialization_keeps_existing_changes():
    from app.data import initialize_database, load_products
    original = client.get('/api/products/p004').json()
    client.patch('/api/products/p004', json={'stock': 3, 'current_price': 11.25})
    initialize_database()
    reloaded = next(p for p in load_products() if p.id == 'p004')
    assert reloaded.stock == 3 and reloaded.current_price == 11.25
    client.patch('/api/products/p004', json={'stock': original['stock'], 'current_price': original['current_price']})


def test_filter_units_and_range_are_respected():
    result = client.get('/api/shopper/products', params={'category':'绿叶蔬菜','unit':'公斤','maxPrice':10}).json()
    assert result['products']
    assert all(p['price']*2 <= 10 for p in result['products'])
    result = client.post('/api/shopper/chat', json={'message':'推荐每斤10到20元的鱼类'}).json()
    assert result['products'] and all(10 <= p['price'] <= 20 for p in result['products'])
    assert not result['fallback_hint']


def test_all_named_positions_reach_every_zone_without_shelf_crossing():
    config = client.get('/api/shopper/config').json()
    for start in config['locations']:
        for zone in config['zones']:
            result = client.get('/api/shopper/route', params={'from':start['id'],'zone':zone['id']})
            assert result.status_code == 200
            path = result.json()['points']
            assert path[0]['id'] == start['id'] and path[-1]['id'] == zone['node']
            for a,b in zip(path,path[1:]):
                for step in range(21):
                    x,y = a['x']+(b['x']-a['x'])*step/20, a['y']+(b['y']-a['y'])*step/20
                    assert not any(z['x'] < x < z['x']+z['width'] and z['y'] < y < z['y']+z['height'] for z in config['zones'])
    assert client.get('/api/shopper/route',params={'zone':'vegetable-zone'}).json()['distance'] == 42


@pytest.mark.parametrize('message', ['推荐0种鱼', '推荐每斤999999999元以内的鱼', '今天天气怎么样', '8到3元的蔬菜'])
def test_unusual_input_does_not_crash(message):
    assert client.post('/api/shopper/chat', json={'message':message}).status_code == 200


def test_real_vision_adapter_and_failure_are_explicit(monkeypatch):
    from app.providers.ai import vision_provider
    from app.providers.ai.client import AIClient
    settings = SimpleNamespace(mock_ai=False, vision_base_url='http://local-model.invalid/v1', vision_api_key='test-only', vision_model='test-model')
    monkeypatch.setattr(vision_provider, 'get_settings', lambda:settings)
    calls = []
    async def fake_post(self, path, payload):
        calls.append(payload)
        return {'choices':[{'message':{'content':'{"product_name":"苹果","category_id":"fruit","confidence":0.9,"alternatives":[],"price":0.01}'}}]}
    monkeypatch.setattr(AIClient, 'post_json', fake_post)
    response = client.post('/api/vision/recognize',files={'image':('apple.png',b'\x89PNGtest','image/png')})
    assert response.status_code == 200 and response.json()['provider'] == 'multimodal-api'
    assert 'price' not in response.json()
    assert calls[0]['messages'][1]['content'][1]['type'] == 'image_url'
    async def fail(self,path,payload):
        raise TimeoutError()
    monkeypatch.setattr(AIClient,'post_json',fail)
    assert client.post('/api/vision/recognize',files={'image':('apple.jpg',b'test','image/jpeg')}).status_code == 503


def test_image_recommendation_is_available_stock_and_name_prioritized():
    v = client.post('/api/vision/recognize',files={'image':('lettuce.png',b'test','image/png')}).json()
    found = client.post('/api/recommendations/by-vision', json={'vision':v, 'limit':20}).json()
    assert found[0]['product']['name'] == '生菜'
    assert all(p['product']['stock']>0 for p in found)
    assert client.post('/api/vision/recognize',files={'image':('bad.txt',b'test','text/plain')}).status_code == 415
