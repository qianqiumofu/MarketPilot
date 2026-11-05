import asyncio
import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.data import _connect
from app.modules.agent.service import guide
from app.modules.settings.service import mutate
from app.providers.ai.client import AIClient

client = TestClient(app)


@pytest.fixture(autouse=True)
def settings_state():
    with _connect() as db:
        db.execute('CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
        db.execute('DELETE FROM app_settings')
    yield
    with _connect() as db:
        db.execute('DELETE FROM app_settings')


def activate():
    state = mutate('create', values=dict(name='测试模型', base_url='https://example.invalid/v1', model='shop-model', api_key='private-test-key'))
    mutate('activate', state['profiles'][0]['id'])


def fake_model(monkeypatch, filters, reply='我为你挑选这些商品。'):
    calls = []
    async def post(self, path, payload):
        calls.append((self, path, payload))
        return {'choices': [{'message': {'content': json.dumps(dict(reply=reply, filters=filters), ensure_ascii=False)}}]}
    monkeypatch.setattr(AIClient, 'post_json', post)
    return calls


def chat(message='挑几样适合清蒸的食材', filters=None):
    response = client.post('/api/shopper/chat', json=dict(message=message, filters=filters or {}))
    assert response.status_code == 200
    return response.json()


def test_mock_response_unchanged_and_never_calls_model(monkeypatch):
    async def forbidden(*args):
        pytest.fail('Mock mode must never contact the model')
    monkeypatch.setattr(AIClient, 'post_json', forbidden)
    message = '每斤20元以内的鱼'
    assert chat(message) == guide(message)
    activate()
    mutate('mock')
    assert chat(message) == guide(message)


def test_enabled_profile_receives_live_context_and_returns_catalog_cards(monkeypatch):
    activate()
    calls = fake_model(monkeypatch, dict(category='鱼类', maxPrice=30, unit='斤', count=2))
    result = chat()
    assert result['mode'] == 'llm' and not result['degraded']
    assert result['products'] and len(result['products']) <= 2
    assert all(p['category'] == '鱼类' and p['stock'] > 0 and p['price'] <= 30 for p in result['products'])
    transport, path, payload = calls[0]
    assert (transport.base_url, transport.api_key, path, payload['model']) == ('https://example.invalid/v1', 'private-test-key', 'chat/completions', 'shop-model')
    prompt = payload['messages'][0]['content']
    assert 'private-test-key' not in prompt
    context = json.loads(prompt.split('当前门店上下文：')[1])
    assert all(p['stock'] > 0 for p in context['available_products'])
    assert all(all(k in p for k in ('name', 'category', 'price', 'unit', 'stock', 'zoneName', 'shelfId', 'shelfCode')) for p in context['available_products'])
    original = client.get('/api/products/p003').json()
    try:
        client.patch('/api/products/p003', json={'stock': 1, 'current_price': 17.25})
        result = chat('鲈鱼')
        context = json.loads(calls[-1][2]['messages'][0]['content'].split('当前门店上下文：')[1])
        product = next(p for p in context['available_products'] if p['id'] == 'p003')
        assert product['stock'] == 1 and product['price'] == 17.25
        assert next(p for p in result['products'] if p['id'] == 'p003')['price'] == 17.25
        client.patch('/api/products/p003', json={'stock': 0})
        chat()
        context = json.loads(calls[-1][2]['messages'][0]['content'].split('当前门店上下文：')[1])
        assert not any(p['id'] == 'p003' for p in context['available_products'])
    finally:
        client.patch('/api/products/p003', json={k: original[k] for k in ('stock', 'current_price')})


def test_multiturn_preserves_conditions_and_supports_clear(monkeypatch):
    activate()
    calls = fake_model(monkeypatch, {'maxPrice': 20, 'unit': '斤'})
    previous = dict(category='鱼类', sort='price-asc')
    result = chat('单价控制在二十块以内', previous)
    assert result['filters']['category'] == '鱼类' and result['filters']['maxPrice'] == 20
    assert all(p['category'] == '鱼类' for p in result['products'])
    assert '鱼类' in calls[0][2]['messages'][0]['content']
    fake_model(monkeypatch, {'category': 'fruit', 'query': None, 'maxPrice': None, 'unit': None, 'sort': 'price-asc'})
    result = chat('想换成适合饭后吃的', dict(category='鱼类', query='鲈鱼', maxPrice=20, unit='斤'))
    assert result['filters']['category'] == '水果' and 'query' not in result['filters']
    assert all(p['category'] == '水果' for p in result['products'])


def test_clarification_relaxation_units_and_alternatives_stay_explicit(monkeypatch):
    activate()
    fake_model(monkeypatch, {'category': '鱼类', 'maxPrice': 20})
    first = chat('预算20元买鱼')
    assert first['needs_clarification'] and first['filters']['category'] == '鱼类'
    assert first['keepResults']
    fake_model(monkeypatch, {'category': '绿叶蔬菜', 'maxPrice': 4, 'unit': '斤'})
    relaxed = chat('推荐每斤4元以内的绿叶蔬菜')
    assert relaxed['fallback_hint'] and relaxed['fallback_hint'] in relaxed['reply']
    assert relaxed['filters']['maxPrice'] == 4 and relaxed['effective_filters']['maxPrice'] > 4
    fake_model(monkeypatch, {'category': '鱼类', 'minPrice': 10, 'maxPrice': 20, 'unit': '斤'})
    bounded = chat('每斤10到20元的鱼')
    assert all(10 <= p['price'] <= 20 for p in bounded['products']) and not bounded['fallback_hint']
    fake_model(monkeypatch, {'query': '三文鱼', 'category': '鱼类'})
    unavailable = chat('三文鱼')
    assert '缺货' in unavailable['reply'] and unavailable['alternatives']


def test_model_can_clear_sort_and_explicit_reset_shows_all_products(monkeypatch):
    activate()
    fake_model(monkeypatch, {'sort': None})
    result = chat('恢复默认排序', {'category': '鱼类', 'maxPrice': 30, 'sort': 'price-asc'})
    assert result['mode'] == 'llm' and result['filters']['sort'] == 'recommended'
    fake_model(monkeypatch, {'category': None, 'query': None, 'maxPrice': None, 'sort': None})
    result = chat('清空条件', {'category': '鱼类', 'maxPrice': 30})
    assert not result['keepResults'] and result['products']
    assert len({p['category'] for p in result['products']}) > 1


@pytest.mark.parametrize('content', [
    'not JSON', '{}', '[]', '{"reply":"ok","filters":{"maxPrice":-1}}',
    '{"reply":"ok","filters":{"category":"不存在的类别"}}',
    '{"reply":"ok","filters":{"sort":"made-up"}}',
    '{"reply":"ok","filters":{"unit":"吨"}}',
    '{"reply":"ok","filters":{"minPrice":20,"maxPrice":3}}',
    '{"reply":"ok","filters":{"count":1.5}}',
    '{"reply":"ok","filters":{"products":["fake"]}}',
    '{"reply":"ok","filters":{},"products":["fake"]}',
    '{"reply":"ok","filters":{"maxPrice":NaN}}',
])
def test_invalid_output_falls_back_without_changing_rule_semantics(monkeypatch, content):
    activate()
    async def post(self, path, payload):
        return {'choices': [{'message': {'content': content}}]}
    monkeypatch.setattr(AIClient, 'post_json', post)
    message = '每斤4元以内的绿叶蔬菜'
    result, expected = chat(message), guide(message)
    assert result['degraded'] and result['mode'] == 'rule'
    for key in ('products', 'filters', 'effective_filters', 'fallback_hint', 'alternatives', 'keepResults'):
        assert result[key] == expected[key]
    assert expected['reply'] in result['reply'] and '规则导购' in result['reply']


@pytest.mark.parametrize('error', [TimeoutError('private-test-key'), httpx.ConnectError('private-test-key'), KeyError('choices')])
def test_transport_errors_are_safe(monkeypatch, error):
    activate()
    async def post(self, path, payload):
        raise error
    monkeypatch.setattr(AIClient, 'post_json', post)
    result = chat('每斤20元以内的鱼')
    assert result['degraded'] and result['products']
    assert 'private-test-key' not in json.dumps(result)


def test_deadline_cancels_slow_model(monkeypatch):
    from app.modules.agent import model_guide
    activate()
    cancelled = []
    async def slow(self, path, payload):
        try:
            await asyncio.sleep(1)
        finally:
            cancelled.append(True)
    monkeypatch.setattr(model_guide, 'MODEL_TIMEOUT', .01)
    monkeypatch.setattr(AIClient, 'post_json', slow)
    assert chat('每斤20元以内的鱼')['degraded']
    assert cancelled
@pytest.mark.parametrize('fence', ['```json\n', '```\n'])
def test_fenced_json_is_accepted(monkeypatch, fence):
    activate()
    async def post(self, path, payload):
        content = json.dumps({'reply': '为你挑选这些鱼。', 'filters': {'category': '鱼类', 'maxPrice': 20, 'unit': '斤'}})
        return {'choices': [{'message': {'content': fence + content + '\n```'}}]}
    monkeypatch.setattr(AIClient, 'post_json', post)
    result = chat('每斤20元以内的鱼')
    assert result['mode'] == 'llm' and not result['degraded'] and result['products']
