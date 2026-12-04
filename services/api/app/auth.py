"""Optional local-demo access; production requires an administrator token."""
import secrets
from fastapi import Header, HTTPException
from .config import get_settings


def require_admin(authorization: str | None = Header(default=None)):
    settings = get_settings()
    if not settings.admin_token:
        if settings.app_env == 'development':
            return
        raise HTTPException(503, '管理接口未配置 ADMIN_TOKEN')
    expected = 'Bearer ' + settings.admin_token
    if not secrets.compare_digest((authorization or '').encode(), expected.encode()):
        raise HTTPException(401, '请提供有效的管理员令牌', headers={'WWW-Authenticate': 'Bearer'})
