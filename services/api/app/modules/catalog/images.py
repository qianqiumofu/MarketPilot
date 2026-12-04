"""Validated catalog photos, stored beside the selected SQLite database."""
from io import BytesIO
import re
from uuid import uuid4
import warnings

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from PIL import Image, ImageOps, UnidentifiedImageError

from ...auth import require_admin
from ...data import _database_path

router = APIRouter(tags=['catalog photos'])
MAX_BYTES = 8 * 1024 * 1024


def image_folder():
    return _database_path().parent / 'catalog-images'


@router.post('/catalog-images', dependencies=[Depends(require_admin)], status_code=201)
async def upload_image(image: UploadFile = File(...)):
    if image.content_type not in {'image/jpeg', 'image/png', 'image/webp'}:
        raise HTTPException(415, '仅支持 JPG、PNG 和 WebP 图片')
    content = await image.read(MAX_BYTES + 1)
    if len(content) > MAX_BYTES:
        raise HTTPException(413, '图片不能超过8MB')
    try:
        with warnings.catch_warnings():
            warnings.simplefilter('error', Image.DecompressionBombWarning)
            with Image.open(BytesIO(content)) as original:
                if original.format not in {'JPEG', 'PNG', 'WEBP'} or original.width * original.height > 20_000_000:
                    raise ValueError('Unsupported image')
                photo = ImageOps.exif_transpose(original)
                photo.thumbnail((1600, 1600))
                # Re-encode to strip metadata and embedded trailing content.
                output = photo.convert('RGB')
                folder = image_folder()
                folder.mkdir(parents=True, exist_ok=True)
                name = uuid4().hex + '.jpg'
                output.save(folder / name, 'JPEG', quality=85)
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombWarning, Image.DecompressionBombError) as error:
        raise HTTPException(422, '无法读取图片，请选择有效的商品照片') from error
    return {'image_url': f'/api/catalog-images/{name}'}


@router.get('/catalog-images/{name}')
def get_image(name: str):
    if not re.fullmatch(r'[a-f0-9]{32}\.jpg', name):
        raise HTTPException(404, '图片不存在')
    path = image_folder() / name
    if not path.is_file():
        raise HTTPException(404, '图片不存在')
    return FileResponse(path, media_type='image/jpeg', headers={'Cache-Control': 'public, max-age=86400'})
