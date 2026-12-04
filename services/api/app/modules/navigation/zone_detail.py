"""Local shelf layouts and orthogonal paths through clear aisle space."""
import heapq
import math

from ...data import PRODUCTS, SHELVES, CATEGORIES
from .service import MAP_ZONES
from .merchandising import product_location


def _obstacles(shelves):
    clearance = 12
    return [(s.map_x-s.width/2-clearance, s.map_y-s.height/2-clearance,
             s.map_x+s.width/2+clearance, s.map_y+s.height/2+clearance) for s in shelves]


def _clear(a, b, obstacles):
    if a[0] != b[0] and a[1] != b[1]:
        return False
    for left, top, right, bottom in obstacles:
        if a[0] == b[0] and left < a[0] < right and min(a[1], b[1]) < bottom and max(a[1], b[1]) > top:
            return False
        if a[1] == b[1] and top < a[1] < bottom and min(a[0], b[0]) < right and max(a[0], b[0]) > left:
            return False
    return True


def shelf_path(entrance, target, shelves, width, height):
    start = (entrance['x'], entrance['y'])
    goal = (target.approach_x, target.approach_y)
    obstacles = _obstacles(shelves)
    xs = sorted({20, width-20, start[0], goal[0], *(x for rect in obstacles for x in (rect[0], rect[2]))})
    ys = sorted({20, height-20, start[1], goal[1], *(y for rect in obstacles for y in (rect[1], rect[3]))})
    nodes = {(x,y) for x in xs for y in ys if 0 <= x <= width and 0 <= y <= height
             and not any(l < x < r and t < y < b for l,t,r,b in obstacles)}
    if start not in nodes or goal not in nodes:
        raise ValueError('区域入口或货架接近点不可通行')
    queue, seen = [(0, start, [start])], set()
    while queue:
        distance, current, path = heapq.heappop(queue)
        if current in seen:
            continue
        seen.add(current)
        if current == goal:
            compact = []
            for point in path:
                if len(compact) > 1 and ((compact[-2][0] == compact[-1][0] == point[0]) or (compact[-2][1] == compact[-1][1] == point[1])):
                    compact[-1] = point
                else:
                    compact.append(point)
            return [dict(x=x,y=y) for x,y in compact], distance
        x, y = current
        xi, yi = xs.index(x), ys.index(y)
        candidates = [(xs[i],y) for i in (xi-1,xi+1) if 0 <= i < len(xs)]
        candidates += [(x,ys[i]) for i in (yi-1,yi+1) if 0 <= i < len(ys)]
        for nxt in candidates:
            if nxt in nodes and nxt not in seen and _clear(current,nxt,obstacles):
                heapq.heappush(queue,(distance+math.dist(current,nxt),nxt,path+[nxt]))
    raise ValueError('暂无可通行的区内货架路线')


def details(zone_id, shelf_ids=(), product_id=None):
    zone = next((z for z in MAP_ZONES if z['id'] == zone_id), None)
    if zone is None:
        raise ValueError('请选择有效商品区')
    shelves = [s for s in SHELVES if s.active and s.zone_id == zone_id]
    targets = list(dict.fromkeys(shelf_ids))
    active_product = next((p for p in PRODUCTS if p.id == product_id and p.zone_id == zone_id),None) if product_id else None
    if product_id and active_product is None:
        raise ValueError('目标商品不存在或不属于该商品区')
    if active_product and active_product.shelf_id not in targets:
        targets.append(active_product.shelf_id)
    if any(sid not in {s.id for s in shelves} for sid in targets):
        raise ValueError('目标货架不存在或不属于该商品区')
    layout = zone['detail']
    from ..agent.service import product_view
    rows, routes = [], []
    for shelf in shelves:
        products = [dict(id=p.id,name=p.name,category=CATEGORIES[p.category_id],price=p.current_price,
                         unit=p.unit.removeprefix('元/'),stock=p.stock,location=product_location(p),
                         **{key: value for key, value in product_view(p).items() if key in {'image', 'imageAtlas'}}) for p in list(PRODUCTS) if p.shelf_id == shelf.id]
        rows.append({**shelf.model_dump(), 'products':products, 'target':shelf.id in targets})
        if shelf.id in targets:
            position = product_location(active_product) if active_product and active_product.shelf_id == shelf.id else None
            target = shelf.model_copy(update={'approach_x':position['approach']['x']}) if position else shelf
            points, distance = shelf_path(layout['entrance'],target,shelves,layout['width'],layout['height'])
            steps = []
            for a,b in zip(points,points[1:]):
                direction = '右' if b['x']>a['x'] else '左' if b['x']<a['x'] else '下' if b['y']>a['y'] else '上'
                length = math.hypot(b['x']-a['x'], b['y']-a['y'])
                steps.append(f'沿区内通道向{direction}约{max(1,round(length*.03))}米')
            steps.append(f'到达{position["locationLabel"] if position else "货架"+shelf.code+"的取货侧"}，请核对商品标签')
            routes.append(dict(shelfId=shelf.id,shelfCode=shelf.code,points=points,distance=round(distance*.03),steps=steps,
                               productId=active_product.id if position else None,locationLabel=position['locationLabel'] if position else shelf.code))
    return dict(zoneId=zone_id,zoneName=zone['name'],kind=zone['kind'],width=layout['width'],height=layout['height'],
                entrance=layout['entrance'],shelves=rows,routes=routes,activeProductId=product_id,
                note='A/B/C为演示陈列分段；路线从区域入口到陈列段取货侧，距离为估算。本图不是实店测绘图，不表示精确层高和实时定位。')
