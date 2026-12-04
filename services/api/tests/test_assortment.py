from collections import Counter
from types import SimpleNamespace
from app import data
from app.schemas import Product


def use_database(monkeypatch, tmp_path):
    monkeypatch.setattr(data,'get_settings',lambda:SimpleNamespace(database_url='sqlite:///'+str(tmp_path/'assortment.db')))
    data.initialize_database()


def test_full_assortment_is_valid_and_balanced(monkeypatch,tmp_path):
    use_database(monkeypatch,tmp_path)
    batch=[p for p in data.STORE['products'] if p.get('seedVersion')==2]
    assert len(batch)==120 and len({p['id'] for p in batch})==120 and len({p['name'] for p in batch})==120
    assert set(Counter(p['zoneId'] for p in batch).values())=={20}
    products={p.id:p for p in data.load_products()}
    assert len(products)==164
    extra = [item for item in data.STORE["products"] if item.get("seedVersion")==3]
    assert Counter(item["zoneId"] for item in extra) == {zone: 3 for zone in data.ZONE_IDS}
    batch += extra
    for item in batch:
        product=products['fw-'+item['id']]
        data.validate_location(product)
        assert product.shelf_id==item['shelfId'] and product.stock>0
        assert product.current_price>0
        with data._connect() as db:
            assert db.execute('SELECT count(*) FROM price_history WHERE product_id=?',(product.id,)).fetchone()[0]==1
    assert all(sum(p.shelf_id==s.id for p in products.values())>=10 for s in data.SHELVES)


def test_upgrade_keeps_existing_values_and_skips_same_name(monkeypatch,tmp_path):
    use_database(monkeypatch,tmp_path)
    first=next(p for p in data.STORE['products'] if p.get('seedVersion')==2)
    with data._connect() as db:
        db.execute("DELETE FROM price_history WHERE product_id LIKE 'fw-basic-%'")
        db.execute("DELETE FROM products WHERE id LIKE 'fw-basic-%'")
        db.execute('DELETE FROM schema_migrations WHERE version=2')
        db.execute("UPDATE products SET current_price=99.9, stock=0 WHERE id='p004'")
        db.execute("INSERT INTO products VALUES (?,?,?,?,?,?,?,?,?)",('manual-existing',first['name'],'leafy_vegetable',None,88.8,'元/斤',7,'vegetable-zone','shelf-v03'))
    data.initialize_database()
    snapshot=[p.model_dump() for p in data.load_products()]
    apple=next(p for p in snapshot if p['id']=='p004')
    assert apple['current_price']==99.9 and apple['stock']==0
    existing=[p for p in snapshot if p['name']==first['name']]
    assert len(existing)==1 and existing[0]['id']=='manual-existing' and existing[0]['current_price']==88.8
    with data._connect() as db:
        history_count=db.execute('SELECT count(*) FROM price_history').fetchone()[0]
        assert not db.execute('SELECT 1 FROM price_history WHERE product_id=?',('fw-'+first['id'],)).fetchone()
    data.initialize_database()
    assert [p.model_dump() for p in data.load_products()]==snapshot
    with data._connect() as db:
        assert db.execute('SELECT count(*) FROM price_history').fetchone()[0]==history_count
