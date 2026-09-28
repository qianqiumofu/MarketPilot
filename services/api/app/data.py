from datetime import datetime, timezone
from .schemas import PriceRecord, Product, Shelf, Zone

PRODUCTS: list[Product] = [
    Product(id="p001", name="上海青", category_id="leafy_vegetable", current_price=6.8, unit="元/斤", stock=42, zone_id="vegetable-zone", shelf_id="shelf-v03"),
    Product(id="p002", name="生菜", category_id="leafy_vegetable", current_price=5.5, unit="元/斤", stock=35, zone_id="vegetable-zone", shelf_id="shelf-v02"),
    Product(id="p003", name="鲈鱼", category_id="fish", current_price=28.0, unit="元/斤", stock=12, zone_id="aquatic-zone", shelf_id="shelf-a01"),
    Product(id="p004", name="苹果", category_id="fruit", current_price=9.9, unit="元/斤", stock=60, zone_id="fruit-zone", shelf_id="shelf-f01"),
]

ZONES: list[Zone] = [
    Zone(id="entrance", name="入口", map_x=0, map_y=5),
    Zone(id="vegetable-zone", name="蔬菜区", map_x=2, map_y=2),
    Zone(id="fruit-zone", name="水果区", map_x=5, map_y=2),
    Zone(id="aquatic-zone", name="水产区", map_x=8, map_y=2),
    Zone(id="checkout", name="收银台", map_x=5, map_y=8),
]

SHELVES: list[Shelf] = [
    Shelf(id="shelf-v02", zone_id="vegetable-zone", code="V-02", map_x=2, map_y=3),
    Shelf(id="shelf-v03", zone_id="vegetable-zone", code="V-03", map_x=3, map_y=3),
    Shelf(id="shelf-f01", zone_id="fruit-zone", code="F-01", map_x=5, map_y=3),
    Shelf(id="shelf-a01", zone_id="aquatic-zone", code="A-01", map_x=8, map_y=3),
]

PRICE_HISTORY: list[PriceRecord] = [
    PriceRecord(product_id="p001", price=6.5, source="history", recorded_at=datetime.now(timezone.utc)),
    PriceRecord(product_id="p001", price=6.9, source="history", recorded_at=datetime.now(timezone.utc)),
    PriceRecord(product_id="p002", price=5.2, source="history", recorded_at=datetime.now(timezone.utc)),
]

CATEGORY_PLACEMENT = {
    "leafy_vegetable": ("vegetable-zone", "shelf-v03"),
    "vegetable": ("vegetable-zone", "shelf-v02"),
    "fruit": ("fruit-zone", "shelf-f01"),
    "fish": ("aquatic-zone", "shelf-a01"),
}