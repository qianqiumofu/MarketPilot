"""Transactional layout management; shopper readers use the same records."""
from uuid import uuid4
from typing import Literal
from fastapi import Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from ...auth import require_admin
from ...data import _connect
from ...schemas import Shelf
from .router import router

class ShelfWrite(BaseModel):
    model: Literal["auto", "standard", "compact", "long", "cold", "island", "bakery"] = "auto"
    model_config = ConfigDict(extra='forbid')
    zone_id: str
    code: str = Field(min_length=1, max_length=40)
    name: str = Field(default='', max_length=80)
    map_x: int
    map_y: int
    width: int = Field(default=100, ge=20, le=400)
    height: int = Field(default=60, ge=20, le=260)
    approach_x: int
    approach_y: int
    active: bool = True

class Transfer(BaseModel):
    model_config = ConfigDict(extra='forbid')
    target_shelf_id: str


def snapshot(db):
    return [Shelf.model_validate_json(r['value']) for r in db.execute('SELECT value FROM shelf_layouts')]


def validate_layout(shelf, shelves):
    from ..navigation.service import MAP_ZONES
    from ..navigation.zone_detail import shelf_path
    zone = next((z for z in MAP_ZONES if z['id'] == shelf.zone_id), None)
    if zone is None or not shelf.code.strip():
        raise HTTPException(422, '请选择商品区并填写货架编号')
    if any(s.id != shelf.id and s.code.casefold() == shelf.code.casefold() for s in shelves):
        raise HTTPException(409, '货架编号已存在')
    if not shelf.active:
        return
    layout = zone['detail']
    if not (0 <= shelf.map_x-shelf.width/2 < shelf.map_x+shelf.width/2 <= layout['width'] and
            0 <= shelf.map_y-shelf.height/2 < shelf.map_y+shelf.height/2 <= layout['height'] and
            0 <= shelf.approach_x <= layout['width'] and 0 <= shelf.approach_y <= layout['height']):
        raise HTTPException(422, '货架及取货点必须位于区域图内')
    peers = [s for s in shelves if s.id != shelf.id and s.active and s.zone_id == shelf.zone_id]
    if any(abs(s.map_x-shelf.map_x) < (s.width+shelf.width)/2+24 and
           abs(s.map_y-shelf.map_y) < (s.height+shelf.height)/2+24 for s in peers):
        raise HTTPException(422, '货架重叠或通道不足24像素')
    try:
        for target in [*peers, shelf]:
            shelf_path(layout['entrance'], target, [*peers, shelf], layout['width'], layout['height'])
    except ValueError as error:
        raise HTTPException(422, str(error))


def write_shelf(payload, shelf_id=None):
    with _connect() as db:
        db.execute('BEGIN IMMEDIATE')
        shelves = snapshot(db)
        previous = next((s for s in shelves if s.id == shelf_id), None)
        if shelf_id and previous is None:
            raise HTTPException(404, '货架不存在')
        values = {**(previous.model_dump() if previous else {}), **payload.model_dump(exclude_unset=True)}
        shelf = Shelf(**{**values, 'id': shelf_id or 'shelf-'+uuid4().hex[:8]})
        if not shelf.active and db.execute('SELECT 1 FROM products WHERE shelf_id=?', (shelf.id,)).fetchone():
            raise HTTPException(409, '请先迁移货架上的全部商品，再停用货架')
        validate_layout(shelf, shelves)
        db.execute('INSERT OR REPLACE INTO shelf_layouts VALUES (?,?)', (shelf.id,shelf.model_dump_json()))
        db.execute('UPDATE products SET zone_id=? WHERE shelf_id=?', (shelf.zone_id,shelf.id))
        return shelf


@router.post('/shelves', status_code=201, response_model=Shelf, dependencies=[Depends(require_admin)])
def create_shelf(payload: ShelfWrite):
    return write_shelf(payload)


@router.put('/shelves/{shelf_id}', response_model=Shelf, dependencies=[Depends(require_admin)])
def update_shelf(shelf_id: str, payload: ShelfWrite):
    return write_shelf(payload, shelf_id)


@router.post('/shelves/{shelf_id}/transfer', dependencies=[Depends(require_admin)])
def transfer_products(shelf_id: str, payload: Transfer):
    with _connect() as db:
        db.execute('BEGIN IMMEDIATE')
        shelves = snapshot(db)
        source = next((s for s in shelves if s.id == shelf_id), None)
        target = next((s for s in shelves if s.id == payload.target_shelf_id), None)
        if source is None or target is None:
            raise HTTPException(404, '货架不存在')
        if source.id == target.id or not target.active:
            raise HTTPException(422, '请选择另一个启用中的目标货架')
        count = db.execute('UPDATE products SET zone_id=?,shelf_id=? WHERE shelf_id=?', (target.zone_id,target.id,source.id)).rowcount
        return dict(moved=count, target_shelf_id=target.id)
