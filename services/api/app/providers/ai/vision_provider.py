"""Owned by B: image bytes -> neutral VisionResult. No pricing or recommendation logic."""
from abc import ABC, abstractmethod
from ...schemas import VisionResult


class VisionProvider(ABC):
    @abstractmethod
    async def recognize(self, *, content: bytes, filename: str) -> VisionResult:
        raise NotImplementedError


class MockVisionProvider(VisionProvider):
    async def recognize(self, *, content: bytes, filename: str) -> VisionResult:
        del content
        lowered = filename.lower()
        rules = [
            (("fish", "鱼"), ("鲈鱼", "fish", 0.92)),
            (("apple", "苹果"), ("苹果", "fruit", 0.95)),
            (("lettuce", "生菜"), ("生菜", "leafy_vegetable", 0.91)),
        ]
        for keywords, (name, category, confidence) in rules:
            if any(keyword in lowered for keyword in keywords):
                return VisionResult(product_name=name, category_id=category, confidence=confidence, provider="mock")
        return VisionResult(product_name="待确认商品", category_id="unknown", confidence=0.45, alternatives=["leafy_vegetable", "fruit"], provider="mock")


def get_vision_provider() -> VisionProvider:
    # B replaces only this provider selection when the real multimodal API is connected.
    return MockVisionProvider()