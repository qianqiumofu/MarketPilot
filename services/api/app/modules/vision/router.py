from ..settings.capabilities import require_capability
from fastapi import APIRouter, File, HTTPException, UploadFile
from ...providers.ai.vision_provider import VisionProvider, get_vision_provider
from ...schemas import VisionResult

router = APIRouter(tags=["B - vision"])
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_IMAGE_BYTES = 8 * 1024 * 1024

@router.post("/vision/recognize", response_model=VisionResult, dependencies=[require_capability('vision')])
async def recognize_product(image: UploadFile = File(...)):
    """Shared by both clients. B owns raw image handling and neutral recognition output."""
    if image.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(status_code=415, detail="Only JPEG, PNG and WebP images are supported")
    content = await image.read()
    if not content:
        raise HTTPException(status_code=422, detail="Image is empty")
    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image exceeds 8 MB")
    provider: VisionProvider = get_vision_provider()
    try:
        return await provider.recognize(content=content, filename=image.filename or "image")
    except Exception as error:
        if isinstance(error, HTTPException):
            raise
        raise HTTPException(status_code=503, detail='图片识别服务暂不可用，请手动确认商品或切回演示模式') from error
