from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field


class Product(BaseModel):
    id: str
    name: str = Field(min_length=1, max_length=80)
    category_id: str
    image_url: str | None = None
    current_price: float = Field(ge=0, allow_inf_nan=False)
    unit: str
    stock: int = Field(ge=0)
    zone_id: str
    shelf_id: str


class ProductCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    category_id: str
    current_price: float = Field(ge=0, allow_inf_nan=False)
    unit: str
    stock: int = Field(ge=0)
    zone_id: str
    shelf_id: str
    image_url: str | None = None


class ProductUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    category_id: str | None = None
    current_price: float | None = Field(default=None, ge=0, allow_inf_nan=False)
    unit: str | None = None
    stock: int | None = Field(default=None, ge=0)
    zone_id: str | None = None
    shelf_id: str | None = None
    image_url: str | None = None


class Zone(BaseModel):
    id: str
    name: str
    map_x: int
    map_y: int
    kind: Literal['wall_cold', 'block', 'center_island', 'shelf_rows'] = 'block'
    detail_width: int = 480
    detail_height: int = 300


class ShelfSection(BaseModel):
    id: str
    name: str
    keywords: list[str] = Field(default_factory=list)


class Shelf(BaseModel):
    model: Literal["auto", "standard", "compact", "long", "cold", "island", "bakery"] = "auto"
    active: bool = True
    id: str
    zone_id: str
    code: str
    map_x: int
    map_y: int
    width: int = 130
    height: int = 100
    approach_x: int = 0
    approach_y: int = 0
    name: str = ''
    sections: list[ShelfSection] = Field(default_factory=list)


class PriceRecord(BaseModel):
    product_id: str
    price: float
    source: Literal["history", "purchase", "market"]
    recorded_at: datetime


class PriceRecordCreate(BaseModel):
    product_id: str
    price: float = Field(ge=0, allow_inf_nan=False)
    source: Literal["history", "purchase", "market"]


class PriceSuggestionRequest(BaseModel):
    product_id: str | None = None
    product_name: str | None = Field(default=None, min_length=1, max_length=80)
    history_average: float | None = Field(default=None, ge=0, allow_inf_nan=False)
    purchase_price: float | None = Field(default=None, ge=0, allow_inf_nan=False)
    market_price: float | None = Field(default=None, ge=0, allow_inf_nan=False)


class PriceSuggestion(BaseModel):
    suggested_price: float
    weights: dict[str, float]
    explanation: str


class VisionResult(BaseModel):
    product_name: str
    category_id: str
    confidence: float = Field(ge=0, le=1)
    alternatives: list[str] = []
    provider: str = "mock"


class PlacementRequest(BaseModel):
    category_id: str


class PlacementSuggestion(BaseModel):
    zone_id: str
    shelf_id: str
    reason: str


class RecommendationRequest(BaseModel):
    category_id: str | None = None
    max_price: float | None = Field(default=None, ge=0, allow_inf_nan=False)
    limit: int = Field(default=5, ge=1, le=20)


class RecommendationItem(BaseModel):
    product: Product
    reason: str


class AgentChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1500)
    conversation_id: str | None = None


class AgentChatResponse(BaseModel):
    reply: str
    items: list[RecommendationItem]
    suggested_route_stops: list[str]
    parsed_filters: dict[str, str | float | None]
    needs_clarification: bool = False
    fallback_hint: str | None = None
    degraded: bool = False


class VisionRecommendationRequest(BaseModel):
    vision: VisionResult
    max_price: float | None = Field(default=None, ge=0, allow_inf_nan=False)
    limit: int = Field(default=5, ge=1, le=20)

class RouteRequest(BaseModel):
    start_zone_id: str = "entrance"
    target_zone_ids: list[str]


class RouteResponse(BaseModel):
    stops: list[str]
    description: str
