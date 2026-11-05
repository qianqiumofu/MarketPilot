"""Shared, explicit demo shelf sections for readable customer wayfinding."""
from ...data import SHELVES


def product_location(product):
    shelf = next(s for s in SHELVES if s.id == product.shelf_id)
    sections = shelf.sections
    if not sections:
        return dict(shelfCode=shelf.code,locationLabel=shelf.code,bayId='',bayName='',
                    x=shelf.map_x,y=shelf.map_y,approach=dict(x=shelf.approach_x,y=shelf.approach_y),side='取货侧')
    # Longest matching keyword wins, so 鱿鱼 is placed with soft seafood, not generic 鱼.
    ranked = [(len(word),-i,i) for i,section in enumerate(sections) for word in section.keywords if word in product.name]
    index = max(ranked)[2] if ranked else 0
    section = sections[index]
    x = round(shelf.map_x-shelf.width/2+shelf.width*(index+.5)/len(sections),2)
    side = '南侧' if shelf.approach_y > shelf.map_y else '北侧'
    return dict(shelfCode=shelf.code,bayId=section.id,bayName=section.name,
                locationLabel=f'{shelf.code} · {section.id}段 {section.name} · {side}取货',
                x=x,y=shelf.map_y,approach=dict(x=x,y=shelf.approach_y),side=side)
