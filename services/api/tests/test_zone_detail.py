from fastapi.testclient import TestClient
from app.main import app
from app.data import SHELVES, _connect, initialize_database, load_products
from app.modules.navigation.zone_detail import shelf_path
from app.schemas import Shelf

client = TestClient(app)


def test_config_layout_and_every_shelf_route_avoid_shelves():
    config = client.get('/api/shopper/config').json()
    assert {z['kind'] for z in config['zones']} == {'wall_cold','block','center_island','shelf_rows'}
    assert len(config['shelves']) == len(SHELVES)
    for zone in config['zones']:
        own = [s for s in config['shelves'] if s['zone_id'] == zone['id']]
        response = client.get('/api/shopper/zone-detail',params={'zone':zone['id'],'shelves':','.join(s['id'] for s in own)})
        assert response.status_code == 200
        detail = response.json()
        assert len(detail['routes']) == len(own)
        assert detail['entrance'] == zone['detail']['entrance']
        for route in detail['routes']:
            target = next(s for s in own if s['id'] == route['shelfId'])
            assert route['points'][0] == detail['entrance']
            assert route['points'][-1] == {'x':target['approach_x'],'y':target['approach_y']}
            assert route['steps'] and route['distance'] >= 0
            for a,b in zip(route['points'],route['points'][1:]):
                assert a['x'] == b['x'] or a['y'] == b['y']
                for step in range(101):
                    x,y = a['x']+(b['x']-a['x'])*step/100,a['y']+(b['y']-a['y'])*step/100
                    assert 0 <= x <= detail['width'] and 0 <= y <= detail['height']
                    assert not any(s['map_x']-s['width']/2 < x < s['map_x']+s['width']/2 and s['map_y']-s['height']/2 < y < s['map_y']+s['height']/2 for s in own)


def test_local_path_detours_around_intervening_shelf():
    blocker = Shelf(id='block',zone_id='z',code='B',map_x=240,map_y=150,width=100,height=100)
    target = Shelf(id='target',zone_id='z',code='T',map_x=400,map_y=60,width=70,height=40,approach_x=240,approach_y=30)
    points,distance = shelf_path({'x':240,'y':280},target,[blocker,target],480,300)
    assert distance > 250 and any(p['x'] != 240 for p in points)
    assert all(not (178 < p['x'] < 302 and 88 < p['y'] < 212) for p in points)


def test_invalid_zone_or_cross_zone_shelf_is_rejected():
    for params in [{'zone':'missing'}, {'zone':'fruit-zone','shelves':'shelf-v02'}, {'zone':'fruit-zone','shelves':'missing'}]:
        assert client.get('/api/shopper/zone-detail',params=params).status_code == 422
    detail = client.get('/api/shopper/zone-detail',params={'zone':'fruit-zone'}).json()
    assert not detail['routes'] and not any(s['target'] for s in detail['shelves'])


def test_shelf_distribution_uses_current_catalog_and_preserves_stock_status():
    original = client.get('/api/products/p004').json()
    try:
        client.patch('/api/products/p004',json={'current_price':13.15,'stock':0})
        detail = client.get('/api/shopper/zone-detail',params={'zone':'fruit-zone'}).json()
        product = next(p for s in detail['shelves'] for p in s['products'] if p['id']=='p004')
        assert product['price'] == 13.15 and product['stock'] == 0
    finally:
        client.patch('/api/products/p004',json={k:original[k] for k in ('stock','current_price')})


def test_layout_migration_is_idempotent_and_preserves_products():
    before = [p.model_dump() for p in load_products()]
    initialize_database()
    initialize_database()
    assert [p.model_dump() for p in load_products()] == before
    with _connect() as db:
        for shelf in SHELVES:
            row = db.execute('SELECT * FROM shelves WHERE id=?',(shelf.id,)).fetchone()
            assert (row['map_x'],row['map_y'],row['width'],row['approach_x']) == (shelf.map_x,shelf.map_y,shelf.width,shelf.approach_x)
        assert db.execute("SELECT kind FROM zones WHERE id='fruit-zone'").fetchone()['kind'] == 'center_island'


def test_multistop_legs_keep_shared_endpoints_and_zero_length_first_stop():
    result = client.get('/api/shopper/route-multi',params={'from':'fruit-zone','zones':'fruit-zone,vegetable-zone,meat-zone'}).json()
    assert result['legs'][0][0]['id'] == 'fruit-zone'
    assert len(result['legs'][0]) == 1
    for previous,leg in zip(result['legs'],result['legs'][1:]):
        assert previous[-1] == leg[0]
    assert all(leg[-1]['id'] == zone for leg,zone in zip(result['legs'],result['zones']))

def test_all_products_have_valid_sections_and_clear_bay_routes():
    from app.data import PRODUCTS
    from app.modules.navigation.merchandising import product_location
    from app.modules.navigation.zone_detail import details
    checked=set()
    for product in PRODUCTS:
        location=product_location(product)
        shelf=next(s for s in SHELVES if s.id==product.shelf_id)
        assert location['bayId'] in {s.id for s in shelf.sections}
        assert shelf.map_x-shelf.width/2 < location['x'] < shelf.map_x+shelf.width/2
        assert location['y']==shelf.map_y and shelf.code in location['locationLabel']
        if (shelf.id,location['bayId']) in checked: continue
        checked.add((shelf.id,location['bayId']))
        detail=details(product.zone_id,(),product.id)
        route=next(r for r in detail['routes'] if r['productId']==product.id)
        assert route['points'][-1]==location['approach']
        assert location['bayId']+'段' in route['steps'][-1]
        own=[s for s in SHELVES if s.zone_id==product.zone_id]
        for a,b in zip(route['points'],route['points'][1:]):
            for step in range(101):
                x,y=a['x']+(b['x']-a['x'])*step/100,a['y']+(b['y']-a['y'])*step/100
                assert not any(s.map_x-s.width/2 < x < s.map_x+s.width/2 and s.map_y-s.height/2 < y < s.map_y+s.height/2 for s in own)
    assert len(checked)==21


def test_product_wayfinding_is_consistent_across_apis():
    products=client.get('/api/shopper/products').json()['products']
    milk=next(p for p in products if p['name']=='低脂纯牛奶')
    yogurt=next(p for p in products if p['name']=='草莓酸奶')
    cheese=next(p for p in products if p['name']=='切达芝士片')
    assert [p['bayId'] for p in (milk,yogurt,cheese)]==['A','B','C']
    for product in (milk,yogurt,cheese):
        detail=client.get('/api/shopper/zone-detail',params={'zone':product['zoneId'],'product':product['id']}).json()
        assert detail['activeProductId']==product['id']
        assert detail['routes'][0]['locationLabel']==product['locationLabel']
    assert client.get('/api/shopper/zone-detail',params={'zone':'fruit-zone','product':milk['id']}).status_code==422
    assert client.get('/api/shopper/zone-detail',params={'zone':'dairy-zone','product':'missing'}).status_code==422
