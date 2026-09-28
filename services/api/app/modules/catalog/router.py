from uuid import uuid4
from fastapi import APIRouter, HTTPException
from ...data import PRICE_HISTORY, PRODUCTS, SHELVES, ZONES
from ...schemas import PriceRecord, Product, ProductCreate, Shelf, Zone

router = APIRouter(tags=["A - catalog"])

@router.get("/products", response_model=list[Product])
def list_products(category_id: str | None = None, max_price: float | None = None):
    result = PRODUCTS
    if category_id:
        result = [p for p in result if p.category_id == category_id]
    if max_price is not None:
        result = [p for p in result if p.current_price <= max_price]
    return result

@router.post("/products", response_model=Product, status_code=201)
def create_product(payload: ProductCreate):
    product = Product(id=f"p-{uuid4().hex[:8]}", **payload.model_dump())
    PRODUCTS.append(product)
    return product

@router.get("/products/{product_id}", response_model=Product)
def get_product(product_id: str):
    product = next((p for p in PRODUCTS if p.id == product_id), None)
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    return product

@router.get("/products/{product_id}/price-history", response_model=list[PriceRecord])
def get_price_history(product_id: str):
    return [record for record in PRICE_HISTORY if record.product_id == product_id]

@router.get("/zones", response_model=list[Zone])
def list_zones():
    return ZONES

@router.get("/shelves", response_model=list[Shelf])
def list_shelves(zone_id: str | None = None):
    return [s for s in SHELVES if zone_id is None or s.zone_id == zone_id]