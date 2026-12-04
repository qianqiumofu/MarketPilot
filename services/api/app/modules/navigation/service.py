"""Corridor-only routes, shared by both navigation API shapes."""
import heapq
import itertools
import math
from ...data import STORE, ZONE_IDS, SHELVES


def node_id(value):
    return ZONE_IDS.get(value, value)


NODES = {node_id(key): value for key, value in STORE['nodes'].items()}
EDGES = [[node_id(a), node_id(b)] for a, b in STORE['edges']]
MAP_ZONES = [{**z, 'id': node_id(z['id']), 'node': node_id(z['node'])} for z in STORE['zones']]


def config():
    return dict(aiConfigured=False, visionMode='mock', demo=True, zones=MAP_ZONES, shelves=[s.model_dump() for s in SHELVES if s.active], nodes=NODES, edges=EDGES,
                locations=[dict(id=key, name=value['name']) for key, value in NODES.items() if value.get('name')])


def shortest_path(start, target):
    queue = [(0, start, [start])]
    seen = set()
    while queue:
        distance, current, path = heapq.heappop(queue)
        if current in seen:
            continue
        seen.add(current)
        if current == target:
            return distance, path
        for a, b in EDGES:
            nxt = b if a == current else a if b == current else None
            if nxt and nxt not in seen:
                weight = math.hypot(NODES[current]['x']-NODES[nxt]['x'], NODES[current]['y']-NODES[nxt]['y'])
                heapq.heappush(queue, (distance+weight, nxt, path+[nxt]))
    raise ValueError('暂无可通行路线')


def route(start, targets):
    if start not in NODES or not NODES[start].get('name'):
        raise ValueError('请选择有效的起点')
    targets = list(dict.fromkeys(targets))
    zones = {z['id']: z for z in MAP_ZONES}
    if not targets or len(targets) > 6 or any(t not in zones for t in targets):
        raise ValueError('请选择1至6个有效商品区')
    best = None
    for order in itertools.permutations(targets):
        pairs = list(zip([start, *order[:-1]], order))
        legs = [shortest_path(a,b) for a,b in pairs]
        total = sum(leg[0] for leg in legs)
        if best is None or total < best[0]:
            best = total, order, legs
    total, order, legs = best
    points, steps, stops, leg_points = [], [], [], []
    accumulated = 0
    for index, (target, (distance, path)) in enumerate(zip(order, legs)):
        for a,b in zip(path,path[1:]):
            src,dst = NODES[a],NODES[b]
            direction = '东（右）' if dst['x']>src['x'] else '西（左）' if dst['x']<src['x'] else '南（下）' if dst['y']>src['y'] else '北（上）'
            meters = max(1, round(math.hypot(src['x']-dst['x'],src['y']-dst['y'])*.09))
            steps.append(f'沿通道向{direction}，前行约{meters}米')
        accumulated += distance
        stops.append(dict(zoneId=target, zoneName=zones[target]['name'], distance=round(accumulated*.09)))
        steps.append(f'第{index+1}站：到达{zones[target]["name"]}入口，请按货架标识寻找商品')
        segment = [{**NODES[key], 'id': key} for key in (path[1:] if points else path)]
        # Each colored leg needs its starting point, even when flattened points omit duplicates.
        leg_points.append([{**NODES[key], 'id': key} for key in path])
        points.extend(segment)
    meters = round(total*.09)
    return dict(fromName=NODES[start]['name'], multi=len(order)>1, zones=list(order), zoneId=order[-1],
                zoneName=zones[order[-1]]['name'], points=points, legs=leg_points, distance=meters, minutes=math.ceil(meters/60),
                steps=steps, stops=stops, **{'from': start})
