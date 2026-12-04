import pytest
from fastapi.testclient import TestClient
from types import SimpleNamespace
from app.main import app
from app import data

client = TestClient(app)

@pytest.fixture(autouse=True)
def isolated(monkeypatch, tmp_path):
    monkeypatch.setattr(data, 'get_settings', lambda: SimpleNamespace(database_url='sqlite:///'+str(tmp_path/'controls.db')))
    data.initialize_database()

@pytest.mark.parametrize('flag,path,payload', [
    ('chat','/agent/chat',{'message':'??'}), ('chat','/shopper/chat',{'message':'??'}),
    ('vision','/vision/recognize',None), ('pricing','/pricing/suggest',{'purchase_price':3}),
    ('placement','/placement/suggest',{'category_id':'fruit'}),
    ('recommendations','/recommendations',{}),
    ('recommendations','/recommendations/by-vision',{'vision':{'product_name':'??','category_id':'fruit','confidence':.9}}),
    ('recommendations','/shopper/chat',{'message':'??'}),
    ('navigation','/navigation/route',{'target_zone_ids':['fruit-zone']}),
    ('navigation','/shopper/route?zone=fruit-zone',None),
    ('navigation','/shopper/route-multi?zones=fruit-zone',None),
    ('navigation','/shopper/zone-detail?zone=fruit-zone',None),
])
def test_disabled_capabilities_block_both_adapters(flag,path,payload):
    assert client.patch('/api/settings/capabilities',json={flag:False}).status_code == 200
    if path.startswith('/shopper/route') or path.startswith('/shopper/zone-detail'):
        response = client.get('/api'+path)
    elif flag == 'vision':
        response = client.post('/api'+path, files={'image':('apple.jpg',b'fake','image/jpeg')})
    else:
        response = client.post('/api'+path,json=payload)
    assert response.status_code == 403, response.text
    assert response.json()['detail']['code'] == 'capability_disabled'
    assert client.get('/api/shopper/config').json()['capabilities'][flag] is False
    assert client.patch('/api/settings/capabilities',json={flag:True}).status_code == 200


def draft(s):
    return {k:v for k,v in s.items() if k not in {'id','sections'}}


def test_move_transfer_retire_and_durable_navigation():
    source = next(s for s in client.get('/api/shelves').json() if s['id']=='shelf-f01')
    # Move within the same zone; existing merchandising sections must survive.
    moved = draft(source)
    moved.update(map_x=source['map_x']+10,approach_x=source['approach_x']+10)
    response = client.put('/api/shelves/'+source['id'],json=moved)
    assert response.status_code == 200, response.text
    data.initialize_database()
    current = next(s for s in client.get('/api/shelves').json() if s['id']==source['id'])
    assert current['map_x']==moved['map_x'] and current['sections']==source['sections']
    detail = client.get('/api/shopper/zone-detail',params={'zone':'fruit-zone','product':'p004'}).json()
    product = next(p for s in detail['shelves'] for p in s['products'] if p['id']=='p004')
    assert detail['routes'][0]['points'][-1] == product['location']['approach']
    assert product['location']['y'] == moved['map_y']
    assert client.put('/api/shelves/'+source['id'],json={**moved,'active':False}).status_code == 409
    target = next(s for s in client.get('/api/shelves').json() if s['zone_id']=='dairy-zone')
    transfer = client.post('/api/shelves/'+source['id']+'/transfer',json={'target_shelf_id':target['id']})
    assert transfer.status_code == 200 and transfer.json()['moved'] > 0
    assert client.get('/api/products/p004').json()['zone_id']=='dairy-zone'
    detail = client.get('/api/shopper/zone-detail',params={'zone':'dairy-zone','product':'p004'}).json()
    assert detail['routes'][0]['shelfId']==target['id']
    assert client.put('/api/shelves/'+source['id'],json={**moved,'active':False}).status_code == 200
    assert source['id'] not in {s['id'] for s in client.get('/api/shopper/config').json()['shelves']}
    assert client.patch('/api/products/p004',json={'shelf_id':source['id'],'zone_id':'fruit-zone'}).status_code == 422


def test_new_shelf_validation_and_cross_zone_move():
    shelves=client.get('/api/shelves').json()
    original=next(s for s in shelves if s['id']=='shelf-f01')
    invalid={**draft(original),'code':'NEW','map_x':-10}
    assert client.post('/api/shelves',json=invalid).status_code==422
    assert client.post('/api/shelves',json={**draft(original),'code':'NEW'}).status_code==422
    # Small shelf in a free corner, then move the occupied fruit shelf into its free location.
    new={**draft(original),'code':'NEW','zone_id':'bakery-zone','map_x':50,'map_y':50,'width':20,'height':20,'approach_x':50,'approach_y':80}
    response=client.post('/api/shelves',json=new)
    assert response.status_code==201,response.text
    new_id=response.json()['id']
    assert client.put('/api/shelves/'+new_id,json={**new,'active':False}).status_code==200
    response=client.put('/api/shelves/'+original['id'],json=new | {'code':original['code']})
    assert response.status_code==200,response.text
    assert client.get('/api/products/p004').json()['zone_id']=='bakery-zone'
    assert client.get('/api/shopper/zone-detail?zone=bakery-zone&product=p004').status_code==200


def test_flags_reject_unknown_and_null():
    for payload in [{'missing':True},{'chat':None},{'chat':'false'}]:
        assert client.patch('/api/settings/capabilities',json=payload).status_code==422


def test_management_requires_admin(monkeypatch):
    from app import auth
    monkeypatch.setattr(auth, 'get_settings', lambda: SimpleNamespace(admin_token='secret', app_env='production'))
    assert client.patch('/api/settings/capabilities',json={'chat':False}).status_code==401
    assert client.post('/api/shelves',json={}).status_code==401
    assert client.post('/api/shelves/shelf-f01/transfer',json={'target_shelf_id':'shelf-v02'}).status_code==401
    assert client.get('/api/settings/capabilities',headers={'Authorization':'Bearer secret'}).status_code==200


@pytest.mark.parametrize('model', ['standard','compact','long','cold','island','bakery'])
def test_shelf_model_is_durable_and_preserved_by_old_clients(model):
    payload = dict(zone_id='fruit-zone',code='F-02',name='model test',map_x=60,map_y=40,width=70,height=40,approach_x=60,approach_y=80,active=True,model=model)
    response = client.post('/api/shelves',json=payload)
    assert response.status_code==201, response.text
    shelf_id=response.json()['id']
    data.initialize_database()
    assert next(s for s in client.get('/api/shelves').json() if s['id']==shelf_id)['model']==model
    payload.pop('model')
    assert client.put('/api/shelves/'+shelf_id,json=payload).json()['model']==model
    detail=client.get('/api/shopper/zone-detail',params={'zone':'fruit-zone','shelves':shelf_id})
    assert detail.status_code==200
    assert next(s for s in detail.json()['shelves'] if s['id']==shelf_id)['model']==model


def test_legacy_shelf_codes_normalize_without_changing_products_or_positions():
    original=next(s for s in data.SHELVES if s.id=='shelf-f01')
    legacy=original.model_copy(update={'code':'FRUIT-01','model':'island'})
    collision=original.model_copy(update={'id':'other','code':'F-01'})
    with data._connect() as db:
        db.execute('UPDATE shelf_layouts SET value=? WHERE id=?',(legacy.model_dump_json(),legacy.id))
        db.execute('INSERT INTO shelf_layouts VALUES (?,?)',(collision.id,collision.model_dump_json()))
    before=[p.model_dump() for p in data.PRODUCTS]
    data.initialize_database()
    normalized=next(s for s in data.SHELVES if s.id==original.id)
    assert normalized.code=='F-02'
    assert normalized.model=='island' and normalized.map_x==original.map_x and normalized.map_y==original.map_y
    assert [p.model_dump() for p in data.PRODUCTS]==before
    data.initialize_database()
    assert next(s for s in data.SHELVES if s.id==original.id).code=='F-02'

def test_saved_skill_guidance_respects_trigger_and_enabled_state():
    from app.modules.settings.skills import skill_guidance

    draft = dict(name="Dinner planning", triggers="dinner, supper", instructions="Ask how many people.")
    response = client.post("/api/settings/skills", json=draft)
    assert response.status_code == 201
    skill_id = response.json()["id"]
    assert client.get("/api/settings/skills").json()[0]["id"] == skill_id
    assert "Ask how many people." in skill_guidance("Plan DINNER")
    assert skill_guidance("Find apples") == ""

    response = client.put(f"/api/settings/skills/{skill_id}", json={**draft, "enabled": False})
    assert response.status_code == 200
    assert skill_guidance("Plan dinner") == ""
    assert client.delete(f"/api/settings/skills/{skill_id}").status_code == 204
    assert client.get("/api/settings/skills").json() == []
