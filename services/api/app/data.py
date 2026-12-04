"""SQLite-backed catalog data with stable module-level collections for callers."""
from datetime import datetime, timezone
import json
import hashlib
import sqlite3
import re
from contextlib import contextmanager
from collections.abc import Sequence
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
        connection.executemany("INSERT OR IGNORE INTO zones(id,name,map_x,map_y) VALUES (?,?,?,?)", [(z.id,z.name,z.map_x,z.map_y) for z in ZONES])
        connection.executemany("INSERT OR IGNORE INTO shelves(id,zone_id,code,map_x,map_y) VALUES (?,?,?,?,?)", [(s.id,s.zone_id,s.code,s.map_x,s.map_y) for s in SEED_SHELVES])
        for table, columns in {
            'zones': {'kind': "TEXT NOT NULL DEFAULT 'block'", 'detail_width': 'INTEGER NOT NULL DEFAULT 480', 'detail_height': 'INTEGER NOT NULL DEFAULT 300'},
            'shelves': {name: 'INTEGER NOT NULL DEFAULT 0' for name in ('width', 'height', 'approach_x', 'approach_y')},
        }.items():
            existing = {row['name'] for row in connection.execute(f'PRAGMA table_info({table})')}
            for name, definition in columns.items():
                if name not in existing:
                    connection.execute(f'ALTER TABLE {table} ADD COLUMN {name} {definition}')
        connection.executemany('UPDATE zones SET kind=?,detail_width=?,detail_height=? WHERE id=?',
                               [(z.kind,z.detail_width,z.detail_height,z.id) for z in ZONES])
        connection.executemany('UPDATE shelves SET map_x=?,map_y=?,width=?,height=?,approach_x=?,approach_y=? WHERE id=?',
                               [(s.map_x,s.map_y,s.width,s.height,s.approach_x,s.approach_y,s.id) for s in SEED_SHELVES])
        if not connection.execute("SELECT 1 FROM schema_migrations WHERE version=1").fetchone():
            for item in STORE['products']:
                if item.get('seedVersion', 1) > 1:
                    continue
                if item['id'] in {'bok-choy', 'lettuce', 'bass', 'apple'}:
                    continue
                zone = ZONE_IDS[item['zoneId']]
                shelf = next(s.id for s in SEED_SHELVES if s.zone_id == zone)
                connection.execute("INSERT OR IGNORE INTO products VALUES (?,?,?,?,?,?,?,?,?)", ('fw-'+item['id'],item['name'],CATEGORY_IDS[item['category']],None,item['price'],'元/'+item['unit'],item['stock'],zone,shelf))
            connection.execute("INSERT INTO schema_migrations VALUES (1)")
        seed_assortment(connection, 2, SEED_SHELVES)
        connection.execute('CREATE TABLE IF NOT EXISTS shelf_layouts(id TEXT PRIMARY KEY, value TEXT NOT NULL)')
        connection.executemany('INSERT OR IGNORE INTO shelf_layouts VALUES (?,?)',
                               [(s.id, s.model_dump_json()) for s in SEED_SHELVES])
        # Normalize only the numeric codes generated by the old workbench.
        aliases = {'fruit-zone': ('FRUIT', 'F'), 'vegetable-zone': ('VEGETABLE', 'V'), 'aquatic-zone': ('AQUATIC', 'A')}
        layouts = [Shelf.model_validate_json(r['value']) for r in connection.execute('SELECT value FROM shelf_layouts ORDER BY id')]
        seed_assortment(connection, 3, layouts)
        used = {s.code.upper() for s in layouts}
        for shelf in layouts:
            alias = aliases.get(shelf.zone_id)
            match = re.fullmatch(re.escape(alias[0])+r'-(\d+)', shelf.code, re.I) if alias else None
            if not match:
                continue
            code = f'{alias[1]}-{int(match[1]):02d}'
            if code.upper() in used:
                number = max([int(m[1]) for c in used if (m := re.fullmatch(re.escape(alias[1])+r'-(\d+)', c))] or [0]) + 1
                code = f'{alias[1]}-{number:02d}'
            used.add(code.upper())
            shelf.code = code
            connection.execute('UPDATE shelf_layouts SET value=? WHERE id=?', (shelf.model_dump_json(), shelf.id))
        connection.commit()


def seed_assortment(connection, version, shelves):
    if not connection.execute('SELECT 1 FROM schema_migrations WHERE version=?', (version,)).fetchone():
        for item in STORE['products']:
            if item.get('seedVersion') != version:
                continue
            zone = ZONE_IDS[item['zoneId']]
            available = [s for s in shelves if s.zone_id == zone and s.active]
            shelf = next((s for s in available if s.id == item['shelfId']), available[0] if available else None)
            if shelf is None:
                continue
            product = Product(id='fw-'+item['id'], name=item['name'], category_id=CATEGORY_IDS[item['category']],
                              current_price=item['price'], unit='元/'+item['unit'], stock=item['stock'],
                              zone_id=zone, shelf_id=shelf.id)
            inserted = connection.execute('''INSERT INTO products
                SELECT :id,:name,:category_id,:image_url,:current_price,:unit,:stock,:zone_id,:shelf_id
                WHERE NOT EXISTS (SELECT 1 FROM products WHERE id=:id OR name=:name)''', product.model_dump())
            if inserted.rowcount:
                connection.execute('INSERT INTO price_history(product_id,price,source,recorded_at) VALUES (?,?,?,?)',
                                   (product.id,product.current_price,'history',datetime.now(timezone.utc).isoformat()))
        connection.execute('INSERT INTO schema_migrations VALUES (?)', (version,))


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
ZONES = [Zone(id=ZONE_IDS[z['id']],name=z['name'],map_x=z['x'],map_y=z['y'],kind=z['kind'],
              detail_width=z['detail']['width'],detail_height=z['detail']['height']) for z in STORE['zones']]
ZONES += [Zone(id='entrance',name='入口',map_x=360,map_y=405),Zone(id='checkout',name='收银台',map_x=584,map_y=365)]
SHELVES = [Shelf(**shelf) for shelf in STORE['shelves']]
CATEGORY_PLACEMENT = {key: (zone,next(s.id for s in SHELVES if s.zone_id==zone)) for key,zone in {'leafy_vegetable':'vegetable-zone','vegetable':'vegetable-zone','fish':'aquatic-zone','seafood':'aquatic-zone','fruit':'fruit-zone','meat':'meat-zone','dairy':'dairy-zone','bakery':'bakery-zone'}.items()}
CATEGORY_PLACEMENT['leafy_vegetable'] = ('vegetable-zone','shelf-v03')


def validate_location(product: Product) -> None:
    if product.category_id not in CATEGORIES:
        raise ValueError('请选择有效的商品类别')
    if not product.name.strip() or product.unit not in {'元/斤','元/公斤','元/盒','元/杯','元/袋','元/个'}:
        raise ValueError('商品名称不能为空，计价单位必须有效')
    shelf = next((s for s in SHELVES if s.id==product.shelf_id),None)
    if shelf is None or not shelf.active or shelf.zone_id != product.zone_id:
        raise ValueError('货架不存在或不属于所选分区')


def save_product(product: Product, previous: Product | None = None, expected_etag: str | None = None) -> None:
    with _connect() as connection:
        connection.execute('BEGIN IMMEDIATE')
        validate_location(product)
        row = connection.execute('SELECT * FROM products WHERE id=?', (product.id,)).fetchone()
        if expected_etag is not None and (row is None or product_etag(Product(**dict(row))) != expected_etag):
            raise StaleProduct('商品已更新，请重新点击编辑加载最新数据；当前修改尚未保存')
        if previous is not None and (row is None or Product(**dict(row)) != previous):
            raise ProductConflict('商品已被其他请求修改，请刷新后重试')
        connection.execute("INSERT OR REPLACE INTO products VALUES (:id,:name,:category_id,:image_url,:current_price,:unit,:stock,:zone_id,:shelf_id)",product.model_dump())
        if previous is None or previous.current_price != product.current_price:
            connection.execute("INSERT INTO price_history(product_id,price,source,recorded_at) VALUES (?,?,?,?)",(product.id,product.current_price,'history',datetime.now(timezone.utc).isoformat()))



def product_etag(product: Product) -> str:
    content = json.dumps(product.model_dump(), sort_keys=True, ensure_ascii=False, separators=(',', ':'))
    return '"' + hashlib.sha256(content.encode()).hexdigest() + '"'


class StaleProduct(ValueError):
    pass


class ProductConflict(ValueError):
    pass


class DatabaseSequence(Sequence):
    """Each iteration reads a fresh snapshot; no process-local catalog cache."""
    def __init__(self, loader):
        self.loader = loader

    def __iter__(self):
        return iter(self.loader())

    def __len__(self):
        return len(self.loader())

    def __getitem__(self, index):
        return self.loader()[index]


SEED_SHELVES = list(SHELVES)
initialize_database()
PRODUCTS = DatabaseSequence(load_products)
PRICE_HISTORY = DatabaseSequence(load_price_history)


# Full records preserve managed layouts across startup.


def load_shelves():
    with _connect() as db:
        return [Shelf.model_validate_json(row['value']) for row in db.execute('SELECT value FROM shelf_layouts ORDER BY id')]


SHELVES = DatabaseSequence(load_shelves)
