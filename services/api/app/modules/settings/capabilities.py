"""Persistent switches shared by every public API adapter."""
import json
from fastapi import Depends, HTTPException
from pydantic import BaseModel, ConfigDict, StrictBool
from ...data import _connect
from ...auth import require_admin
from .router import router

DEFAULTS = dict(chat=True, vision=True, pricing=True, placement=True, recommendations=True, navigation=True)

class CapabilityPatch(BaseModel):
    model_config = ConfigDict(extra='forbid')
    chat: StrictBool | None = None
    vision: StrictBool | None = None
    pricing: StrictBool | None = None
    placement: StrictBool | None = None
    recommendations: StrictBool | None = None
    navigation: StrictBool | None = None


def read_flags(db):
    db.execute('CREATE TABLE IF NOT EXISTS app_settings(key TEXT PRIMARY KEY,value TEXT NOT NULL)')
    row = db.execute("SELECT value FROM app_settings WHERE key='agent_capabilities'").fetchone()
    return {**DEFAULTS, **(json.loads(row['value']) if row else {})}


def capabilities():
    with _connect() as db:
        return read_flags(db)


@router.get('/capabilities')
def get_capabilities():
    return capabilities()


@router.patch('/capabilities')
def update_capabilities(payload: CapabilityPatch):
    values = payload.model_dump(exclude_unset=True)
    if any(v is None for v in values.values()):
        raise HTTPException(422, '能力开关必须为布尔值')
    with _connect() as db:
        db.execute('BEGIN IMMEDIATE')
        flags = {**read_flags(db), **values}
        db.execute("INSERT OR REPLACE INTO app_settings VALUES ('agent_capabilities',?)", (json.dumps(flags),))
        return flags


def require_capability(name):
    def check():
        if not capabilities()[name]:
            raise HTTPException(403, detail={'code': 'capability_disabled', 'capability': name, 'message': '该 Agent 能力已由管理员关闭'})
    return Depends(check)
