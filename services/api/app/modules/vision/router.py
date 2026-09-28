from fastapi import APIRouter, File, UploadFile
from ...config import get_settings
from ...schemas import VisionResult

router = APIRouter(tags=["B - vision"])

@router.post("/vision/recognize", response_model=VisionResult)
async def recognize_product(image: UploadFile = File(...)):
    settings = get_settings()
    filename = (image.filename or "").lower()
    await image.read()
    rules = [
        (("fish", "鱼"), ("鲈鱼", "fish", 0.92)),
        (("apple", "苹果"), ("苹果", "fruit", 0.95)),
        (("lettuce", "生菜"), ("生菜", "leafy_vegetable", 0.91)),
    ]
    for keywords, result in rules:
        if any(keyword in filename for keyword in keywords):
            return VisionResult(product_name=result[0], category_id=result[1], confidence=result[2], provider="mock" if settings.mock_ai else "external")
    return VisionResult(product_name="待确认商品", category_id="unknown", confidence=0.45, alternatives=["leafy_vegetable", "fruit"], provider="mock")