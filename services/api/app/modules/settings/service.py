"""Local demo settings. Secrets stay server-side; public views are explicit projections."""
import json
from uuid import uuid4

from fastapi import HTTPException
from ...config import get_settings
from ...data import _connect

SETTING_KEY = 'ai_profiles_v1'


def _read(db):
    db.execute('CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
    row = db.execute('SELECT value FROM app_settings WHERE key=?', (SETTING_KEY,)).fetchone()
    return json.loads(row['value']) if row else dict(mode='env', active_profile_id=None, profiles=[])


def load_state():
    with _connect() as db:
        return _read(db)


def public_state(state=None):
    state = load_state() if state is None else state
    env = get_settings()
    return dict(
        source='env' if state['mode'] == 'env' else 'database',
        mode=('mock' if env.mock_ai else 'profile') if state['mode'] == 'env' else state['mode'],
        active_profile_id=state['active_profile_id'],
        profiles=[dict(id=p['id'], name=p['name'], base_url=p['base_url'], model=p['model'],
                       key_mask=('****' + p['api_key'][-4:]) if len(p['api_key']) > 4 else '****')
                  for p in state['profiles']],
    )


def mutate(action, profile_id=None, values=None):
    with _connect() as db:
        # Serialize read-modify-write so concurrent changes do not overwrite each other.
        db.execute('BEGIN IMMEDIATE')
        state = _read(db)
        profile = next((p for p in state['profiles'] if p['id'] == profile_id), None)
        if action in {'update', 'activate', 'delete'} and profile is None:
            raise HTTPException(404, '模型配置不存在')
        if action == 'create':
            state['profiles'].append(dict(id=str(uuid4()), **values))
        elif action == 'update':
            profile.update({k: v for k, v in values.items() if k != 'api_key' or v})
        elif action == 'activate':
            state.update(mode='profile', active_profile_id=profile_id)
        elif action == 'mock':
            state.update(mode='mock', active_profile_id=None)
        elif action == 'delete':
            if state['active_profile_id'] == profile_id:
                raise HTTPException(409, '请先切换配置或返回模拟模式，再删除此配置')
            state['profiles'].remove(profile)
        db.execute('INSERT OR REPLACE INTO app_settings(key,value) VALUES (?,?)', (SETTING_KEY, json.dumps(state)))
        return public_state(state)


def effective_settings(defaults=None):
    """No process cache: a saved change takes effect on the next request."""
    defaults = get_settings() if defaults is None else defaults
    state = load_state()
    if state['mode'] == 'env':
        return defaults
    if state['mode'] == 'mock':
        return defaults.model_copy(update={'mock_ai': True})
    profile = next(p for p in state['profiles'] if p['id'] == state['active_profile_id'])
    return defaults.model_copy(update=dict(mock_ai=False, vision_base_url=profile['base_url'],
        vision_api_key=profile['api_key'], vision_model=profile['model'],
        llm_base_url=profile['base_url'], llm_api_key=profile['api_key'], llm_model=profile['model']))
