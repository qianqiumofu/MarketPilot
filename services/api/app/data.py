"""SQLite-backed catalog data with stable module-level collections for callers."""
from datetime import datetime, timezone
import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path

from .config import get_settings
from .schemas import PriceRecord, Product, Shelf, Zone


def _database_path() -> Path:
    url = get_settings().database_url
    if not url.startswith("sqlite:///"):
        raise RuntimeError("Only sqlite DATABASE_URL values are supported")
    path = Path(url.removeprefix("sqlite:///"))
    return path if path.is_absolute() else Path.cwd() / path


@contextmanager
def _connect():
    connection = sqlite3.connect(_database_path())
    connection.row_factory = sqlite3.Row
    try:
        with connection:
            yield connection
    finally:
        connection.close()


def initialize_database() -> None:
    path = _database_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    with _connect() as connection:
        connection.executescript("""
        CREATE TABLE IF NOT EXISTS products (
            id TEXT PRIMARY KEY, name TEXT NOT NULL, category_id TEXT NOT NULL,
            image_url TEXT, current_price REAL NOT NULL, unit TEXT NOT NULL,
            stock INTEGER NOT NULL, zone_id TEXT NOT NULL, shelf_id TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS price_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT, product_id TEXT NOT NULL,
            price REAL NOT NULL, source TEXT NOT NULL, recorded_at TEXT NOT NULL
        );
        """)
        connection.executemany(
            "INSERT OR IGNORE INTO products VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            [
                ("p001", "上海青", "leafy_vegetable", None, 6.8, "元/斤", 42, "vegetable-zone", "shelf-v03"),
                ("p002", "生菜", "leafy_vegetable", None, 5.5, "元/斤", 35, "vegetable-zone", "shelf-v02"),
                ("p003", "鲈鱼", "fish", None, 28.0, "元/斤", 12, "aquatic-zone", "shelf-a01"),
                ("p004", "苹果", "fruit", None, 9.9, "元/斤", 60, "fruit-zone", "shelf-f01"),
            ],
        )
        seed_history = [("p001", 6.5, "history", "2026-10-06T00:00:00+00:00"), ("p001", 6.9, "history", "2026-10-07T00:00:00+00:00"), ("p002", 5.2, "history", "2026-10-07T00:00:00+00:00")]
        connection.executemany(
            "INSERT INTO price_history(product_id, price, source, recorded_at) SELECT ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM price_history WHERE product_id = ? AND price = ? AND source = ?)",
            [row + row[:3] for row in seed_history],
        )
        connection.executescript("""
        CREATE TABLE IF NOT EXISTS schema_migrations(version INTEGER PRIMARY KEY);
        CREATE TABLE IF NOT EXISTS categories(id TEXT PRIMARY KEY, name TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS zones(id TEXT PRIMARY KEY, name TEXT NOT NULL, map_x INTEGER, map_y INTEGER);
        CREATE TABLE IF NOT EXISTS shelves(id TEXT PRIMARY KEY, zone_id TEXT NOT NULL, code TEXT NOT NULL, map_x INTEGER, map_y INTEGER);
        """)
        connection.executemany("INSERT OR IGNORE INTO categories VALUES (?,?)", list(CATEGORIES.items()))
        connection.executemany("INSERT OR IGNORE INTO zones VALUES (?,?,?,?)", [(z.id,z.name,z.map_x,z.map_y) for z in ZONES])
        connection.executemany("INSERT OR IGNORE INTO shelves VALUES (?,?,?,?,?)", [(s.id,s.zone_id,s.code,s.map_x,s.map_y) for s in SHELVES])
        if not connection.execute("SELECT 1 FROM schema_migrations WHERE version=1").fetchone():
            for item in STORE['products']:
                if item['id'] in {'bok-choy', 'lettuce', 'bass', 'apple'}:
                    continue
                zone = ZONE_IDS[item['zoneId']]
                shelf = next(s.id for s in SHELVES if s.zone_id == zone)
                connection.execute("INSERT OR IGNORE INTO products VALUES (?,?,?,?,?,?,?,?,?)", ('fw-'+item['id'],item['name'],CATEGORY_IDS[item['category']],None,item['price'],'元/'+item['unit'],item['stock'],zone,shelf))
            connection.execute("INSERT INTO schema_migrations VALUES (1)")
        connection.commit()


def load_products() -> list[Product]:
    with _connect() as connection:
        return [Product(**dict(row)) for row in connection.execute("SELECT id, name, category_id, image_url, current_price, unit, stock, zone_id, shelf_id FROM products ORDER BY id")]


def persist_product(product: Product) -> None:
    values = product.model_dump()
    with _connect() as connection:
        connection.execute("INSERT OR REPLACE INTO products(id, name, category_id, image_url, current_price, unit, stock, zone_id, shelf_id) VALUES (:id, :name, :category_id, :image_url, :current_price, :unit, :stock, :zone_id, :shelf_id)", values)
        connection.commit()


def load_price_history() -> list[PriceRecord]:
    with _connect() as connection:
        return [PriceRecord(product_id=row["product_id"], price=row["price"], source=row["source"], recorded_at=datetime.fromisoformat(row["recorded_at"])) for row in connection.execute("SELECT product_id, price, source, recorded_at FROM price_history ORDER BY id")]


def reload_price_history() -> list[PriceRecord]:
    return load_price_history()


def persist_price_record(record: PriceRecord) -> None:
    with _connect() as connection:
        connection.execute(
            "INSERT INTO price_history(product_id, price, source, recorded_at) VALUES (?, ?, ?, ?)",
            (record.product_id, record.price, record.source, record.recorded_at.isoformat()),
        )
        connection.commit()


STORE = json.loads((Path(__file__).parent / 'fixtures/store.json').read_text(encoding='utf-8'))
CATEGORIES = {'leafy_vegetable':'绿叶蔬菜','vegetable':'蔬菜','fish':'鱼类','seafood':'海鲜','fruit':'水果','meat':'肉禽','dairy':'乳品','bakery':'烘焙'}
CATEGORY_IDS = {name:key for key,name in CATEGORIES.items()}
ZONE_IDS = {'vegetables':'vegetable-zone','seafood':'aquatic-zone','fruits':'fruit-zone','meat':'meat-zone','dairy':'dairy-zone','bakery':'bakery-zone'}
ZONES = [Zone(id=ZONE_IDS[z['id']],name=z['name'],map_x=z['x'],map_y=z['y']) for z in STORE['zones']]
ZONES += [Zone(id='entrance',name='入口',map_x=360,map_y=405),Zone(id='checkout',name='收银台',map_x=584,map_y=365)]
SHELVES = [Shelf(id='shelf-v02',zone_id='vegetable-zone',code='V-02',map_x=300,map_y=80),Shelf(id='shelf-v03',zone_id='vegetable-zone',code='V-03',map_x=380,map_y=80),Shelf(id='shelf-f01',zone_id='fruit-zone',code='F-01',map_x=100,map_y=80),Shelf(id='shelf-a01',zone_id='aquatic-zone',code='A-01',map_x=550,map_y=80)]
SHELVES += [Shelf(id='shelf-'+key+'01',zone_id=ZONE_IDS[key],code=key.upper()+'-01',map_x=100,map_y=280) for key in ('meat','dairy','bakery')]
CATEGORY_PLACEMENT = {key: (zone,next(s.id for s in SHELVES if s.zone_id==zone)) for key,zone in {'leafy_vegetable':'vegetable-zone','vegetable':'vegetable-zone','fish':'aquatic-zone','seafood':'aquatic-zone','fruit':'fruit-zone','meat':'meat-zone','dairy':'dairy-zone','bakery':'bakery-zone'}.items()}
CATEGORY_PLACEMENT['leafy_vegetable'] = ('vegetable-zone','shelf-v03')


def validate_location(product: Product) -> None:
    if product.category_id not in CATEGORIES:
        raise ValueError('请选择有效的商品类别')
    if not product.name.strip() or product.unit not in {'元/斤','元/公斤','元/盒','元/杯','元/袋','元/个'}:
        raise ValueError('商品名称不能为空，计价单位必须有效')
    shelf = next((s for s in SHELVES if s.id==product.shelf_id),None)
    if shelf is None or shelf.zone_id != product.zone_id:
        raise ValueError('货架不存在或不属于所选分区')


def save_product(product: Product, previous: Product | None = None) -> None:
    validate_location(product)
    with _connect() as connection:
        connection.execute("INSERT OR REPLACE INTO products VALUES (:id,:name,:category_id,:image_url,:current_price,:unit,:stock,:zone_id,:shelf_id)",product.model_dump())
        if previous is None or previous.current_price != product.current_price:
            connection.execute("INSERT INTO price_history(product_id,price,source,recorded_at) VALUES (?,?,?,?)",(product.id,product.current_price,'history',datetime.now(timezone.utc).isoformat()))
    PRODUCTS[:] = load_products()
    PRICE_HISTORY[:] = load_price_history()


initialize_database()
PRODUCTS: list[Product] = load_products()
PRICE_HISTORY: list[PriceRecord] = load_price_history()
