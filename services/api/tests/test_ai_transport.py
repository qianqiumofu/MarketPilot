import asyncio
import httpx
import pytest
from app.providers.ai import client as transport


@pytest.fixture(autouse=True)
def reset_cooldown(monkeypatch):
    monkeypatch.setattr(transport, '_cooldown_until', 0.0)


def test_overlapping_requests_never_reach_provider(monkeypatch):
    entered = asyncio.Event()
    release = asyncio.Event()
    calls = []
    class FakeClient:
        def __init__(self, **kwargs): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *args): pass
        async def post(self, url, **kwargs):
            calls.append(url)
            entered.set()
            await release.wait()
            return httpx.Response(200, json={'ok': True}, request=httpx.Request('POST', url))
    monkeypatch.setattr(transport.httpx, 'AsyncClient', FakeClient)
    async def scenario():
        client = transport.AIClient(base_url='https://example.invalid', api_key='test')
        first = asyncio.create_task(client.post_json('chat/completions', {}))
        await entered.wait()
        try:
            with pytest.raises(RuntimeError, match='already in progress'):
                await client.post_json('chat/completions', {})
        finally:
            release.set()
        assert await first == {'ok': True}
        assert await client.post_json('chat/completions', {}) == {'ok': True}
    asyncio.run(scenario())
    assert len(calls) == 2


@pytest.mark.parametrize('failure', ['429', 'timeout', 'cancel'])
def test_failure_starts_cooldown_without_retry(monkeypatch, failure):
    calls = []
    class FakeClient:
        def __init__(self, **kwargs): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *args): pass
        async def post(self, url, **kwargs):
            calls.append(url)
            if failure == 'cancel': raise asyncio.CancelledError()
            if failure == 'timeout': raise httpx.ReadTimeout('test')
            return httpx.Response(429, json={}, headers={'Retry-After':'60'}, request=httpx.Request('POST', url))
    monkeypatch.setattr(transport.httpx, 'AsyncClient', FakeClient)
    async def scenario():
        client = transport.AIClient(base_url='https://example.invalid', api_key='test')
        expected = {'429':httpx.HTTPStatusError, 'timeout':httpx.ReadTimeout, 'cancel':asyncio.CancelledError}[failure]
        with pytest.raises(expected): await client.post_json('chat/completions', {})
        with pytest.raises(RuntimeError, match='cooling down'): await client.post_json('chat/completions', {})
    asyncio.run(scenario())
    assert len(calls) == 1 and not transport._request_lock.locked()
