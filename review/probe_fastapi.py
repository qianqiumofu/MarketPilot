"""Run in a fresh process per version; writes only isolated review data."""
import json
import os
from pathlib import Path
import sys

root = Path(__file__).resolve().parents[1]
variant = sys.argv[1]
os.environ['DATABASE_URL'] = 'sqlite:///' + (root / 'review' / 'probe.sqlite3').as_posix()
os.environ['MOCK_AI'] = 'true'
if variant == 'submission-python':
    sys.path.insert(0, str(root / 'review/supermarket-submission/c-agent-service'))
    from app import app
else:
    base = root if variant == 'current' else root / 'docs/MarketPilot-main/MarketPilot-main'
    sys.path.insert(0, str(base / 'services/api'))
    from app.main import app
from fastapi.testclient import TestClient

client = TestClient(app)
results = {}
def post(name, path, **kwargs):
    response = client.post(path, **kwargs)
    results[name] = {'status': response.status_code, 'body': response.json()}
    return response.json()

if variant == 'submission-python':
    post('chat', '/api/agent/chat', json={'query': '推荐3-5元的绿叶蔬菜'})
    post('current_contract', '/api/agent/chat', json={'message': '推荐绿叶蔬菜'})
    post('asr_a', '/api/voice/transcribe', json={'audio_url': 'https://example.invalid/a.wav'})
    post('asr_b', '/api/voice/transcribe', json={'audio_url': 'https://example.invalid/b.wav'})
    post('tts', '/api/voice/synthesize', json={'text': '你好'})
    post('image_search', '/api/agent/image-search', json={})
else:
    first = post('missing_budget', '/api/agent/chat', json={'message': '推荐绿叶蔬菜'})
    cid = first.get('conversation_id') or first.get('parsed_filters', {}).get('conversation_id')
    post('followup', '/api/agent/chat', json={'message': '6元以内', 'conversation_id': cid})
    post('relaxation', '/api/agent/chat', json={'message': '5元以内的绿叶蔬菜'})
    post('price_range', '/api/agent/chat', json={'message': '推荐10到30元的鱼'})
    vision = post('vision', '/api/vision/recognize', files={'image': ('apple.jpg', b'not-an-image', 'image/jpeg')})
    placement = post('placement', '/api/placement/suggest', json={'category_id': 'fruit'})
    pricing = post('pricing', '/api/pricing/suggest', json={'history_average': 6.8, 'purchase_price': 5.6, 'market_price': 7.2})
    created = post('create_product', '/api/products', json={'name': 'review-probe-apple', 'category_id': 'fruit', 'current_price': pricing['suggested_price'], 'unit': '元/斤', 'stock': 10, 'zone_id': placement['zone_id'], 'shelf_id': placement['shelf_id']})
    post('new_product_recommendation', '/api/recommendations/by-vision', json={'vision': vision, 'max_price': 20})
    post('navigation', '/api/navigation/route', json={'start_zone_id': 'entrance', 'target_zone_ids': ['fruit-zone']})
    post('voice', '/api/voice/transcribe', json={'audio_url': 'unused'})

out = root / 'review' / (variant + '-probe.json')
out.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding='utf-8')
print(variant, json.dumps({key: {'status': value['status'], 'body': value['body']} for key, value in results.items()}, ensure_ascii=True))
