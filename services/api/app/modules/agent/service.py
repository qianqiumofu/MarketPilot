"""Rule guide shared by the canonical API and FreshWalk presentation adapter."""
import re
from uuid import uuid4
from pydantic import BaseModel, Field, ConfigDict
from ...data import PRODUCTS, CATEGORIES, CATEGORY_IDS, ZONES, STORE
from ...schemas import AgentChatRequest, AgentChatResponse, RecommendationItem


class Filters(BaseModel):
    model_config = ConfigDict(extra="ignore", allow_inf_nan=False)
    category: str | None = None
    query: str | None = Field(default=None, max_length=60)
    minPrice: float | None = Field(default=None, ge=0, le=100000)
    maxPrice: float | None = Field(default=None, ge=0, le=100000)
    count: int | None = Field(default=None, ge=1, le=100)
    unit: str | None = None
    sort: str = "recommended"


def clean(filters):
    return Filters.model_validate(filters or {}).model_dump(exclude_none=True)


def product_view(product):
    from ..navigation.merchandising import product_location
    position = product_location(product)
    meta = next((p for p in STORE['products'] if p['name'] == product.name), None)
    if meta is None:
        meta = next((p for p in STORE['products'] if product.name in p.get('aliases', [])), {})
    zone = next(z for z in ZONES if z.id == product.zone_id)
    return dict(id=product.id, name=product.name, category=CATEGORIES.get(product.category_id, product.category_id),
                price=product.current_price, unit=product.unit.removeprefix('元/'), stock=product.stock,
                zoneId=product.zone_id, zoneName=zone.name, shelfId=product.shelf_id,
                shelfCode=position['shelfCode'], locationLabel=position['locationLabel'], bayId=position['bayId'], bayName=position['bayName'],
                icon=meta.get('icon', '🛒'), image=product.image_url or meta.get('image'),
                imageAtlas=None if product.image_url else meta.get('imageAtlas'),
                description=meta.get('description', '门店在售商品 · '+product.shelf_id))


def matching(filters, in_stock=True):
    f = clean(filters)
    result = []
    category = CATEGORY_IDS.get(f.get('category'), f.get('category'))
    for p in PRODUCTS:
        if in_stock and p.stock <= 0:
            continue
        if category and p.category_id != category and not (category == 'vegetable' and p.category_id == 'leafy_vegetable') and not (category == 'seafood' and p.category_id == 'fish'):
            continue
        view = product_view(p)
        aliases = next((x['aliases'] for x in STORE['products'] if x['name'] == p.name), [])
        if f.get('query') and not any(f['query'] in value for value in [p.name, view['category'], view['zoneName'], *aliases]):
            continue
        unit = f.get('unit')
        native = view['unit']
        price = p.current_price
        if unit:
            if unit == '公斤' and native == '斤':
                price *= 2
            elif unit == '斤' and native == '公斤':
                price /= 2
            elif unit != native:
                continue
        if f.get('minPrice') is not None and price < f['minPrice']:
            continue
        if f.get('maxPrice') is not None and price > f['maxPrice']:
            continue
        result.append(p)
    def sort_price(p):
        native = p.unit.removeprefix('元/')
        return p.current_price * (2 if f.get('unit') == '公斤' and native == '斤' else .5 if f.get('unit') == '斤' and native == '公斤' else 1)
    if f.get('sort') in ('price-asc', 'price-desc'):
        result.sort(key=sort_price, reverse=f['sort'] == 'price-desc')
    return result


def parse(message, previous):
    f = clean(previous)
    if re.search('重新|清空|全部商品|所有商品|重置', message):
        return {}, None, True
    understood = False
    named = next((p for p in sorted(PRODUCTS, key=lambda p: -len(p.name)) if p.name in message), None)
    category = next((name for name in CATEGORIES.values() if name in message), None)
    if not category:
        category = next((name for word,name in [('青菜','绿叶蔬菜'),('鱼','鱼类'),('虾','海鲜'),('牛奶','乳品'),('鸡肉','肉禽'),('猪肉','肉禽'),('面包','烘焙')] if word in message), None)
    if named:
        category = CATEGORIES[named.category_id]
    if category:
        if category != f.get('category'):
            f = {}
        f['category'] = category
        f.pop('query', None)
        understood = True
    if named:
        f['query'] = named.name
    unit = re.search(r'(?:每|/|一)(公斤|斤|盒|杯|袋|个)', message)
    if unit:
        f['unit'] = unit[1]
        understood = True
    if re.search('总预算|预算|总共|一共|总计', message) and not unit:
        return clean(f), '你说的是总预算还是商品单价？当前按单价筛选，请补充“每斤20元以内”等条件。', True
    number = r'(\d+(?:\.\d+)?)'
    interval = re.search(number+r'\s*(?:元|块)?\s*(?:到|至|~|～|—|–|-)\s*'+number, message)
    upper = re.search(r'(?:不超过|不高于|最多|上限)\s*'+number, message) or re.search(number+r'\s*(?:元|块)?\s*(?:以下|以内|封顶)', message)
    lower = re.search(r'(?:不低于|至少|最低)\s*'+number, message) or re.search(number+r'\s*(?:元|块)?\s*(?:以上|起)', message)
    if interval:
        f.update(minPrice=min(100000, float(interval[1])), maxPrice=min(100000, float(interval[2])))
        understood = True
    elif upper or lower:
        if upper:
            f['maxPrice'] = min(100000, float(upper[1])); f.pop('minPrice', None)
        if lower:
            f['minPrice'] = min(100000, float(lower[1]))
            if not upper:
                f.pop('maxPrice', None)
        understood = True
    elif re.search('便宜|实惠|低价', message):
        f['sort'] = 'price-asc'; f.pop('count', None)
        if f.get('maxPrice') is not None:
            f['maxPrice'] = round(f['maxPrice'] * .8, 2)
        understood = True
    count = re.search(r'([一二两三四五六七八九十]|\d+)\s*(?:种|款)', message)
    if count:
        f['count'] = max(1, min(100, dict(zip('一二两三四五六七八九十', [1,2,2,3,4,5,6,7,8,9,10])).get(count[1], int(count[1]) if count[1].isdigit() else 1)))
        understood = True
    if f.get('minPrice', 0) > f.get('maxPrice', float('inf')):
        return clean(previous), '价格下限高于上限，请重新给出有效范围。', True
    return clean(f), None, understood


def guide(message, previous=None):
    f, clarification, understood = parse(message, previous)
    if clarification:
        return dict(reply=clarification, filters=f, keepResults=True, needs_clarification=True, products=[], total=0)
    if not understood:
        return dict(reply='请告诉我商品名称、类别或单价，例如“每斤20元以内的鱼”。', filters=f, keepResults=True, products=[], total=0)
    return resolve_filters(f)


def resolve_filters(f, *, ask_budget=True):
    """Shared catalog decisions for both rule and model understanding."""
    f = clean(f)
    if ask_budget and f.get('category') and not f.get('query') and f.get('maxPrice') is None and f.get('minPrice') is None and f.get('sort') != 'price-asc':
        return dict(reply='好的，想把单价控制在多少元以内？', filters=f, keepResults=True, needs_clarification=True, products=[], total=0)
    found = matching(f)
    hint = None
    effective = f.copy()
    # Explicit lower/upper intervals stay exact. Relax only an upper budget.
    if not found and f.get('maxPrice') is not None and f.get('minPrice') is None and not f.get('query'):
        for factor in (1.1, 1.2):
            relaxed = round(f['maxPrice'] * factor, 2)
            found = matching({**f, 'maxPrice': relaxed})
            if found:
                effective['maxPrice'] = relaxed
                hint = f'原预算内暂无商品，已放宽到{relaxed:g}元/{f.get("unit", "标示单位")}，请确认是否接受。'
                break
    alternatives = []
    if not found:
        unavailable = next((p for p in matching(f, in_stock=False) if p.stock == 0), None)
        if unavailable:
            alternatives = [product_view(p) for p in matching({'category': CATEGORIES[unavailable.category_id]})[:3]]
            reply = f'{unavailable.name}暂时缺货。下面是同类别有货的替代商品。'
        else:
            reply = '暂时没有符合条件的在售商品，请提高预算或更换类别。'
    else:
        reply = hint or f'为你找到{len(found)}款符合条件的在售商品。点击“带我去”查看路线。'
    selected = found[:f.get('count', 100)]
    return dict(reply=reply, filters=f, effective_filters=effective, products=[product_view(p) for p in selected], total=len(found), alternatives=alternatives,
                fallback_hint=hint, keepResults=False, needs_clarification=False, mode='rule')


SESSIONS = {}


def handle_chat(payload: AgentChatRequest):
    cid = payload.conversation_id or str(uuid4())
    if len(SESSIONS) > 2000:
        SESSIONS.clear()
    result = guide(payload.message, SESSIONS.get(cid, {}))
    SESSIONS[cid] = result['filters']
    ids = {p['id'] for p in result['products']}
    items = [RecommendationItem(product=p, reason=f'价格{p.current_price}{p.unit}，库存{p.stock}') for p in PRODUCTS if p.id in ids]
    filters = result['filters']
    return AgentChatResponse(reply=result['reply'], items=items, suggested_route_stops=list(dict.fromkeys(i.product.zone_id for i in items)),
                             parsed_filters={'category_id': CATEGORY_IDS.get(filters.get('category')), 'max_price': filters.get('maxPrice'), 'conversation_id': cid},
                             needs_clarification=result.get('needs_clarification', False), fallback_hint=result.get('fallback_hint'))
