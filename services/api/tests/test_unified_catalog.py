from io import BytesIO
import subprocess
import sys
import os
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

from app.main import app
from app.config import get_settings

client = TestClient(app)


def photo():
    buffer = BytesIO()
    Image.new('RGB', (32, 20), '#36a86d').save(buffer, format='PNG')
    return ('商品照片.png', buffer.getvalue(), 'image/png')


def test_uploaded_photo_and_product_survive_a_fresh_process():
    upload = client.post('/api/catalog-images', files={'image': photo()})
    assert upload.status_code == 201
    image_url = upload.json()['image_url']
    response = client.get(image_url)
    assert response.status_code == 200
    assert response.headers['content-type'] == 'image/jpeg'
    with Image.open(BytesIO(response.content)) as image:
        assert image.size == (32, 20)
    payload = dict(name='整合验收菠菜', category_id='leafy_vegetable', unit='元/斤',
                   zone_id='vegetable-zone', shelf_id='shelf-v02', current_price=8.5,
                   stock=20, image_url=image_url)
    created = client.post('/api/products', json=payload)
    assert created.status_code == 201
    product_id = created.json()['id']
    results = client.get('/api/shopper/products', params={'query': payload['name']}).json()['products']
    assert results[0]['image'] == image_url
    assert results[0]['imageAtlas'] is None
    assert results[0]['price'] == 8.5
    env = {**os.environ, 'PYTHONPATH': str(Path(__file__).resolve().parents[1])}
    code = 'from app.data import load_products\nassert any(p.id == '+repr(product_id)+' and p.image_url == '+repr(image_url)+' for p in load_products())'
    subprocess.run([sys.executable, '-c', code], env=env, check=True)
    current = client.get('/api/products/' + product_id)
    assert client.patch('/api/products/' + product_id, headers={'If-Match':current.headers['etag']}, json={'stock':0}).status_code == 200
    assert client.get('/api/shopper/products', params={'query':payload['name']}).json()['products'] == []


def test_catalog_photos_are_protected_and_invalid_content_is_rejected(monkeypatch):
    monkeypatch.setattr(get_settings(), 'admin_token', 'photo-test')
    assert client.post('/api/catalog-images', files={'image': photo()}).status_code == 401
    headers = {'Authorization':'Bearer photo-test'}
    assert client.post('/api/catalog-images', headers=headers, files={'image':('apple.png', b'not-an-image','image/png')}).status_code == 422
    assert client.post('/api/catalog-images', headers=headers, files={'image':('data.svg', b'<svg/>','image/svg+xml')}).status_code == 415
    assert client.get('/api/catalog-images/startup.log').status_code == 404


def test_named_history_lookup_and_original_photo_metadata():
    by_id = client.post('/api/pricing/suggest', json={'product_id':'p002'}).json()
    by_name = client.post('/api/pricing/suggest', json={'product_name':'生菜'}).json()
    assert by_name == by_id
    products = client.get('/api/shopper/products', params={'query':'苹果'}).json()['products']
    apple = next(p for p in products if p['id'] == 'p004')
    assert apple['image'] == '/images/apple.jpg'


def test_every_seed_product_has_a_local_photo_and_distinct_atlas_cell(monkeypatch, tmp_path):
    from types import SimpleNamespace
    from app import data
    from app.modules.agent.service import product_view
    monkeypatch.setattr(data, 'get_settings', lambda: SimpleNamespace(database_url='sqlite:///'+str(tmp_path/'photos.db')))
    data.initialize_database()
    public = Path(__file__).resolve().parents[3] / 'apps/customer-web/public'
    views = [product_view(p) for p in data.load_products()]
    assert len(views) == 164
    for view in views:
        assert view["image"]
        assert (public / view['image'].lstrip('/')).is_file()
    atlas = [v for v in views if v['imageAtlas']]
    assert len(atlas) == 138
    assert len({(v['image'],v['imageAtlas']['index']) for v in atlas}) == 138
