import json
import os
import subprocess
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.data import _connect

client = TestClient(app)
PREFIX = '/api/settings/ai'
SECRET = 'test-private-key-9876'


@pytest.fixture(autouse=True)
def isolated_settings():
    # Settings tests share the temporary catalog DB, never the demo database.
    with _connect() as db:
        db.execute('CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
        db.execute('DELETE FROM app_settings')
    yield
    with _connect() as db:
        db.execute('DELETE FROM app_settings')


def create():
    response = client.post(PREFIX + '/profiles', json=dict(name='课堂模型', base_url='https://example.invalid/v1', model='vision-demo', api_key=SECRET))
    assert response.status_code == 201
    assert SECRET not in response.text
    return response.json()['profiles'][0]['id']


def test_profile_lifecycle_and_runtime_switch(monkeypatch):
    from app.providers.ai.client import AIClient
    assert client.get(PREFIX).json()['source'] == 'env'
    pid = create()
    assert client.get(PREFIX).json()['mode'] == 'mock'
    response = client.patch(f'{PREFIX}/profiles/{pid}', json={'name': '已编辑', 'api_key': ''})
    assert response.status_code == 200 and SECRET not in response.text
    assert response.json()['profiles'][0]['key_mask'] == '****9876'
    assert client.post(f'{PREFIX}/profiles/{pid}/activate').status_code == 200
    assert client.get('/health').json()['mock_ai'] is False
    assert client.get('/api/shopper/config').json()['visionMode'] == 'api'
    calls = []
    async def fake_post(self, path, payload):
        calls.append((self.base_url, self.api_key, payload['model']))
        return {'choices': [{'message': {'content': json.dumps(dict(product_name='苹果', category_id='fruit', confidence=.9))}}]}
    monkeypatch.setattr(AIClient, 'post_json', fake_post)
    image = {'image': ('apple.png', b'\x89PNGtest', 'image/png')}
    assert client.post('/api/vision/recognize', files=image).json()['provider'] == 'multimodal-api'
    assert calls == [('https://example.invalid/v1', SECRET, 'vision-demo')]
    assert client.delete(f'{PREFIX}/profiles/{pid}').status_code == 409
    assert client.post(PREFIX + '/mock').json()['mode'] == 'mock'
    assert client.post('/api/vision/recognize', files=image).json()['provider'] == 'mock'
    assert client.delete(f'{PREFIX}/profiles/{pid}').json()['profiles'] == []


def test_multiple_profiles_and_cross_process_persistence():
    first = create()
    response = client.post(PREFIX + '/profiles', json=dict(name='备用', base_url='http://localhost:9000/v1', model='backup', api_key='other-secret'))
    second = response.json()['profiles'][1]['id']
    client.post(f'{PREFIX}/profiles/{first}/activate')
    client.post(f'{PREFIX}/profiles/{second}/activate')
    env = dict(os.environ, PYTHONPATH=str(Path(__file__).resolve().parents[1]))
    result = subprocess.run([sys.executable, '-c', 'from app.modules.settings.service import public_state; import json; print(json.dumps(public_state()))'], env=env, capture_output=True, text=True, check=True)
    state = json.loads(result.stdout)
    assert state['active_profile_id'] == second
    assert SECRET not in result.stdout and 'other-secret' not in result.stdout


def test_invalid_settings_never_echo_credentials():
    for changes in ({'base_url': 'file:///private'}, {'base_url': 'https://user:password@example.invalid'}, {'name': ''}, {'model': ''}, {'api_key': ''}, {'api_key': {'secret': SECRET}}):
        payload = dict(name='测试', base_url='https://example.invalid/v1', model='model', api_key=SECRET)
        payload.update(changes)
        response = client.post(PREFIX + '/profiles', json=payload)
        assert response.status_code == 422
        assert SECRET not in response.text and 'password' not in response.text
    assert client.post(PREFIX + '/profiles/missing/activate').status_code == 404
    pid = create()
    assert client.patch(f'{PREFIX}/profiles/{pid}', json={'model': None}).status_code == 422


def test_endpoints_are_generated_from_routes():
    result = client.get('/api/settings/endpoints')
    assert result.status_code == 200
    rows = result.json()
    assert any(row['path'] == '/api/settings/ai/profiles' and row['method'] == 'POST' for row in rows)
    assert any(row['path'] == '/api/products' and row['module'] for row in rows)
    assert all(row['summary'] and not row['path'].endswith('{path:path}') for row in rows)
