import os
import subprocess
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.config import get_settings
from app.data import PRODUCTS, ProductConflict, save_product, _connect

client = TestClient(app)


def test_price_sources_are_separate_and_rounding_is_exact():
    with _connect() as db:
        old = list(db.execute('SELECT * FROM price_history WHERE product_id=?', ('p001',)))
        db.execute('DELETE FROM price_history WHERE product_id=?', ('p001',))
        for value, source in [(10, 'history'), (1000, 'market'), (2000, 'purchase')]:
            db.execute('INSERT INTO price_history(product_id,price,source,recorded_at) VALUES (?,?,?,?)', ('p001', value, source, '2026-11-09T00:00:00+00:00'))
    try:
        result = client.post('/api/pricing/suggest', json={'product_id': 'p001'}).json()
        assert result['suggested_price'] == 10
        assert result['weights'] == {'history': 1.0}
        assert client.post('/api/pricing/suggest', json={'purchase_price': 6, 'market_price': 8}).json()['suggested_price'] == 6.83
        assert client.post('/api/pricing/suggest', json={'product_id': 'missing', 'market_price': 8}).status_code == 404
    finally:
        with _connect() as db:
            db.execute('DELETE FROM price_history WHERE product_id=?', ('p001',))
            db.executemany('INSERT INTO price_history VALUES (?,?,?,?,?)', [tuple(r) for r in old])


def test_external_write_visible_without_restart_and_stale_write_rejected():
    before = next(p for p in PRODUCTS if p.id == 'p001')
    env = dict(os.environ, PYTHONPATH=str(Path(__file__).resolve().parents[1]))
    code = "from app.data import _connect\nwith _connect() as db: db.execute('UPDATE products SET stock=stock+1 WHERE id=?', ('p001',))"
    subprocess.run([sys.executable, '-c', code], env=env, check=True)
    try:
        assert client.get('/api/products/p001').json()['stock'] == before.stock + 1
        with pytest.raises(ProductConflict):
            save_product(before.model_copy(update={'stock': 0}), before)
        assert client.get('/api/products/p001').json()['stock'] == before.stock + 1
    finally:
        with _connect() as db:
            db.execute('UPDATE products SET stock=? WHERE id=?', (before.stock, before.id))


def test_admin_access_and_fail_closed(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, 'admin_token', 'test-admin-token')
    for method, path, body in [
        ('post', '/api/products', {}),
        ('patch', '/api/products/p001', {'stock': 0}),
        ('post', '/api/products/p001/price-history', {}),
        ('get', '/api/settings/ai', None),
        ('post', '/api/settings/ai/mock', {}),
    ]:
        assert client.request(method, path, json=body).status_code == 401
    assert client.get('/api/products').status_code == 200
    assert client.get('/api/settings/ai', headers={'Authorization': 'Bearer wrong'}).status_code == 401
    assert client.get('/api/settings/ai', headers={'Authorization': 'Bearer test-admin-token'}).status_code == 200
    monkeypatch.setattr(settings, 'admin_token', '')
    monkeypatch.setattr(settings, 'app_env', 'production')
    assert client.get('/api/settings/ai').status_code == 503
    assert client.get('/api/products').status_code == 200
