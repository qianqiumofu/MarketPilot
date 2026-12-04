from typing import Annotated
from urllib.parse import urlsplit

from fastapi import APIRouter, Request, Depends
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from pydantic import BaseModel, ConfigDict, StringConstraints, field_validator
from ...auth import require_admin
from .service import mutate, public_state


class PrivateValidationRoute(APIRoute):
    def get_route_handler(self):
        handler = super().get_route_handler()
        async def protected(request):
            try:
                return await handler(request)
            except RequestValidationError:
                # FastAPI normally echoes invalid input, which may contain credentials.
                return JSONResponse(status_code=422, content={'detail': '配置格式无效，请检查名称、HTTP地址、模型和密钥；字段不可为null'})
        return protected


router = APIRouter(prefix='/settings', tags=['system settings'], route_class=PrivateValidationRoute, dependencies=[Depends(require_admin)])
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
Url = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
Key = Annotated[str, StringConstraints(strip_whitespace=True, max_length=4096)]


class ProfileCreate(BaseModel):
    model_config = ConfigDict(extra='forbid')
    name: Text
    base_url: Url
    model: Text
    api_key: Key

    @field_validator('base_url')
    @classmethod
    def valid_url(cls, value):
        parsed = urlsplit(value)
        if parsed.scheme not in {'http', 'https'} or not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment:
            raise ValueError('Use an HTTP prefix without credentials, query or fragment')
        _ = parsed.port
        return value.rstrip('/')

    @field_validator('api_key')
    @classmethod
    def nonempty_key(cls, value):
        if not value:
            raise ValueError('A new profile needs an API key')
        return value


class ProfilePatch(BaseModel):
    model_config = ConfigDict(extra='forbid')
    name: Text | None = None
    base_url: Url | None = None
    model: Text | None = None
    api_key: Key | None = None

    @field_validator('name', 'base_url', 'model', 'api_key')
    @classmethod
    def reject_null(cls, value):
        if value is None:
            raise ValueError('Null fields are not allowed')
        return value

    @field_validator('base_url')
    @classmethod
    def valid_url(cls, value):
        return ProfileCreate.valid_url(value)


@router.get('/ai', summary='读取模型配置和密钥掩码')
def get_ai():
    return public_state()


@router.post('/ai/profiles', status_code=201, summary='新增模型配置')
def create_profile(payload: ProfileCreate):
    return mutate('create', values=payload.model_dump())


@router.patch('/ai/profiles/{profile_id}', summary='修改模型配置 空密钥保留原值')
def update_profile(profile_id: str, payload: ProfilePatch):
    return mutate('update', profile_id, payload.model_dump(exclude_unset=True))


@router.post('/ai/profiles/{profile_id}/activate', summary='启用模型配置 下一次识别生效')
def activate_profile(profile_id: str):
    return mutate('activate', profile_id)


@router.delete('/ai/profiles/{profile_id}', summary='删除未启用的模型配置')
def delete_profile(profile_id: str):
    return mutate('delete', profile_id)


@router.post('/ai/mock', summary='切回演示模拟识别')
def mock_mode():
    return mutate('mock')


@router.get('/endpoints', summary='列出当前后端API接口')
def endpoints(request: Request):
    # OpenAPI also resolves routers included lazily by newer FastAPI versions.
    return sorted([
        dict(method=method.upper(), path=path,
             summary=operation.get('summary') or operation.get('operationId', method),
             module=', '.join(operation.get('tags', [])) or 'system')
        for path, operations in request.app.openapi()['paths'].items()
        if '{path:path}' not in path
        for method, operation in operations.items()
        if method in {'get', 'post', 'patch', 'delete', 'put', 'trace'}
    ], key=lambda row: (row['path'], row['method']))
