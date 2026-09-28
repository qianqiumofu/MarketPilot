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
};

export type Zone = { id: string; name: string; map_x: number; map_y: number };
export type RouteResponse = { stops: string[]; description: string };

export type ApiError = { code: string; message: string; details?: unknown };