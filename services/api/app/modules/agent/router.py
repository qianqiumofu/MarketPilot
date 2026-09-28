import re
from uuid import uuid4
from fastapi import APIRouter
from ...schemas import AgentChatRequest, AgentChatResponse, RecommendationRequest
from ..recommendation.router import recommend

router = APIRouter(tags=["C - agent"])

CATEGORY_KEYWORDS = {
    "leafy_vegetable": ("绿叶", "青菜", "蔬菜", "生菜"),
    "fish": ("鱼", "水产"),
    "fruit": ("水果", "苹果"),
}

@router.post("/agent/chat", response_model=AgentChatResponse)
def chat(payload: AgentChatRequest):
    category_id = next((category for category, words in CATEGORY_KEYWORDS.items() if any(word in payload.message for word in words)), None)
    price_match = re.search(r"(?:价格|预算|不超过|以内|以下)[^0-9]*(\d+(?:\.\d+)?)", payload.message)
    if not price_match:
        price_match = re.search(r"(\d+(?:\.\d+)?)\s*元", payload.message)
    max_price = float(price_match.group(1)) if price_match else None
    items = recommend(RecommendationRequest(category_id=category_id, max_price=max_price))
    stops = list(dict.fromkeys(item.product.zone_id for item in items))
    reply = f"为你找到 {len(items)} 件符合条件的商品。" if items else "暂时没有找到符合条件且有库存的商品。"
    return AgentChatResponse(reply=reply, items=items, suggested_route_stops=stops, parsed_filters={"category_id": category_id, "max_price": max_price, "conversation_id": payload.conversation_id or str(uuid4())})