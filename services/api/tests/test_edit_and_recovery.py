import importlib.util
from pathlib import Path
import sqlite3
from contextlib import closing

import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.data import _database_path

client = TestClient(app)


def test_two_editors_stale_form_does_not_overwrite_or_add_history():
    payload = dict(name='并发测试苹果', category_id='fruit', unit='元/斤', stock=5,
                   current_price=9, zone_id='fruit-zone', shelf_id='shelf-f01')
    created = client.post('/api/products', json=payload)
    url = '/api/products/' + created.json()['id']
    first = client.get(url)
    second = client.get(url)
    assert first.headers['etag'] == created.headers['etag']
    updated = client.patch(url, headers={'If-Match': first.headers['etag']}, json={'current_price': 10})
    assert updated.status_code == 200
    assert updated.headers['etag'] != first.headers['etag']
    history = client.get(url + '/price-history').json()
    stale = client.patch(url, headers={'If-Match': second.headers['etag']}, json={'current_price': 8, 'stock': 0})
    assert stale.status_code == 412
    assert client.get(url).json()['current_price'] == 10
    assert client.get(url).json()['stock'] == 5
    assert client.get(url + '/price-history').json() == history
    refreshed = client.get(url)
    assert client.patch(url, headers={'If-Match': refreshed.headers['etag']}, json={'stock': 0}).status_code == 200


def test_snapshot_restore_keeps_data_and_never_overwrites(tmp_path):
    script = Path(__file__).resolve().parents[3] / 'scripts/database_snapshot.py'
    spec = importlib.util.spec_from_file_location('database_snapshot', script)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    backup, restored = tmp_path / 'backup.db', tmp_path / 'restored.db'
    module.snapshot(_database_path(), backup)
    module.snapshot(backup, restored)
    with closing(sqlite3.connect(_database_path())) as original, closing(sqlite3.connect(restored)) as copy:
        try:
            for table in ('products', 'price_history', 'schema_migrations'):
                assert original.execute(f'SELECT * FROM {table} ORDER BY 1').fetchall() == copy.execute(f'SELECT * FROM {table} ORDER BY 1').fetchall()
        finally:
            original.close()
            copy.close()
    before = backup.read_bytes()
    with pytest.raises(FileExistsError):
        module.snapshot(_database_path(), backup)
    assert backup.read_bytes() == before
    invalid = tmp_path / 'invalid.db'
    invalid.write_text('not sqlite')
    with pytest.raises(sqlite3.DatabaseError):
        module.snapshot(invalid, tmp_path / 'failed.db')
    assert not (tmp_path / 'failed.db').exists()
