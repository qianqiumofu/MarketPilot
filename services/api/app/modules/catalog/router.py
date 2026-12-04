from uuid import uuid4
from fastapi import APIRouter, HTTPException, Depends, Header, Response
from ...data import PRICE_HISTORY, PRODUCTS, SHELVES, ZONES, persist_price_record, save_product, CATEGORIES, ProductConflict, StaleProduct, product_etag
from ...schemas import PriceRecord, PriceRecordCreate, Product, ProductCreate, ProductUpdate, Shelf, Zone

from ...auth import require_admin

router = APIRouter(tags=["A - catalog"])

@router.get("/products", response_model=list[Product])
def list_products(category_id: str | None = None, max_price: float | None = None):
    result = list(PRODUCTS)
    if category_id:
        result = [p for p in result if p.category_id == category_id]
    if max_price is not None:
        result = [p for p in result if p.current_price <= max_price]
    return result

@router.post("/products", response_model=Product, status_code=201, dependencies=[Depends(require_admin)])
def create_product(payload: ProductCreate, response: Response):
    product = Product(id=f"p-{uuid4().hex[:8]}", **payload.model_dump())
    try:
        save_product(product)
    except StaleProduct as error:
        raise HTTPException(status_code=412, detail=str(error))
    except ProductConflict as error:
        raise HTTPException(status_code=409, detail=str(error))
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error))
    response.headers["ETag"] = product_etag(product)
    return product


@router.patch("/products/{product_id}", response_model=Product, dependencies=[Depends(require_admin)])
def update_product(product_id: str, payload: ProductUpdate, response: Response, if_match: str | None = Header(default=None)):
    previous = next((product for product in PRODUCTS if product.id == product_id), None)
    if previous is None:
        raise HTTPException(status_code=404, detail="Product not found")
    updates = payload.model_dump(exclude_unset=True)
    if any(value is None and key != 'image_url' for key,value in updates.items()):
        raise HTTPException(status_code=422, detail='商品必填字段不能为null')
    product = Product.model_validate({**previous.model_dump(), **updates})
    try:
        save_product(product, previous, if_match)
    except StaleProduct as error:
        raise HTTPException(status_code=412, detail=str(error))
    except ProductConflict as error:
        raise HTTPException(status_code=409, detail=str(error))
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error))
    response.headers["ETag"] = product_etag(product)
    return product

@router.get("/products/{product_id}", response_model=Product)
def get_product(product_id: str, response: Response):
    product = next((p for p in PRODUCTS if p.id == product_id), None)
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    response.headers["ETag"] = product_etag(product)
    return product

@router.get("/products/{product_id}/price-history", response_model=list[PriceRecord])
def get_price_history(product_id: str):
    if not any(p.id == product_id for p in PRODUCTS):
        raise HTTPException(status_code=404, detail='Product not found')
    return [record for record in PRICE_HISTORY if record.product_id == product_id]


@router.post("/products/{product_id}/price-history", response_model=PriceRecord, status_code=201, dependencies=[Depends(require_admin)])
def add_price_history(product_id: str, payload: PriceRecordCreate):
    if product_id != payload.product_id:
        raise HTTPException(status_code=400, detail="Product id does not match price record")
    if not any(product.id == product_id for product in PRODUCTS):
        raise HTTPException(status_code=404, detail="Product not found")
    from datetime import datetime, timezone
    record = PriceRecord(**payload.model_dump(), recorded_at=datetime.now(timezone.utc))
    persist_price_record(record)
    return record

@router.get("/zones", response_model=list[Zone])
def list_zones():
    return ZONES

@router.get("/shelves", response_model=list[Shelf])
def list_shelves(zone_id: str | None = None, include_inactive: bool = False):
    return [s for s in SHELVES if (include_inactive or s.active) and (zone_id is None or s.zone_id == zone_id)]


@router.get('/categories')
def list_categories():
    return [{'id': key, 'name': value} for key,value in CATEGORIES.items()]
