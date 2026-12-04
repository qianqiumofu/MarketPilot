export type Product = {
  id: string;
  name: string;
  category_id: string;
  image_url?: string | null;
  current_price: number;
  unit: string;
  stock: number;
  zone_id: string;
  shelf_id: string;
};

export type VisionResult = {
  product_name: string;
  category_id: string;
  confidence: number;
  alternatives: string[];
  provider: string;
};

export type PlacementSuggestion = {
  zone_id: string;
  shelf_id: string;
  reason: string;
};

export type PriceSuggestion = {
  suggested_price: number;
  weights: Record<string, number>;
  explanation: string;
};

export type VisionRecommendationRequest = {
  vision: VisionResult;
  max_price?: number | null;
  limit?: number;
};
export type RecommendationItem = { product: Product; reason: string };

export type AgentChatResponse = {
  reply: string;
  items: RecommendationItem[];
  suggested_route_stops: string[];
  parsed_filters: Record<string, string | number | null>;
  needs_clarification: boolean;
  fallback_hint?: string | null;
  degraded: boolean;
};

export type ZoneKind = "wall_cold" | "block" | "center_island" | "shelf_rows";
export type Zone = { id: string; name: string; map_x: number; map_y: number; kind: ZoneKind; detail_width: number; detail_height: number };
export type RouteResponse = { stops: string[]; description: string };

export type ApiError = { code: string; message: string; details?: unknown };

export type Category = { id: string; name: string };
export type ShelfSection = { id: string; name: string; keywords: string[] };
export type ShelfModel = "auto" | "standard" | "compact" | "long" | "cold" | "island" | "bakery";
export type Shelf = { model?: ShelfModel; active: boolean; id: string; zone_id: string; code: string; name: string; sections: ShelfSection[]; map_x: number; map_y: number; width: number; height: number; approach_x: number; approach_y: number };
export type ProductUpdate = Partial<Omit<Product, "id">>;
export type PriceRecord = { product_id: string; price: number; source: "history" | "purchase" | "market"; recorded_at: string };
export type ShopperProduct = { id: string; name: string; category: string; price: number; unit: string; stock: number; zoneId: string; zoneName: string; shelfId: string; shelfCode: string; locationLabel: string; bayId: string; bayName: string; icon: string; image?: string | null; imageAtlas?: {width:number; height:number; columns:number; rows:number; index:number} | null; description: string };
export type ShopperFilters = { category?: string; query?: string; minPrice?: number; maxPrice?: number; count?: number; unit?: string; sort?: string };
export type ShopperChatRequest = { message:string; filters?:ShopperFilters; history?:{role:'user'|'assistant';content:string}[] };
export type ShopperResponse = { reply: string; products: ShopperProduct[]; total: number; filters: ShopperFilters; effective_filters?: ShopperFilters; keepResults: boolean; alternatives?: ShopperProduct[]; fallback_hint?: string | null; needs_clarification?: boolean };

export type ZoneDetail = {
  zoneId: string; zoneName: string; kind: ZoneKind; width: number; height: number;
  entrance: { x: number; y: number }; note: string; activeProductId?: string | null;
  shelves: (Shelf & { target: boolean; products: { id: string; name: string; category: string; price: number; unit: string; stock: number; location: ProductLocation }[] })[];
  routes: { shelfId: string; shelfCode: string; points: { x: number; y: number }[]; distance: number; steps: string[]; productId?: string | null; locationLabel?: string }[];
};
export type ProductLocation = { shelfCode: string; locationLabel: string; bayId: string; bayName: string; x: number; y: number; approach: {x: number; y: number}; side: string };
