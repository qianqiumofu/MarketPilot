"""Shared transport only. It must not contain B/C prompts or business decisions."""
from typing import Any
import asyncio
import threading
import time
import httpx

_request_lock = threading.Lock()
_cooldown_until = 0.0


class AIClient:
    def __init__(self, *, base_url: str, api_key: str, timeout: float = 30.0):
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.timeout = timeout

    async def post_json(self, path: str, payload: dict[str, Any]) -> dict[str, Any]:
        global _cooldown_until
        if not self.base_url or not self.api_key:
            raise RuntimeError("AI provider is not configured; enable MOCK_AI or set API credentials")
        # Single-process demo: chat and vision share one request slot, without retries.
        if not _request_lock.acquire(blocking=False):
            raise RuntimeError('AI request already in progress')
        try:
            if time.monotonic() < _cooldown_until:
                raise RuntimeError('AI provider cooling down after a timeout or rate limit')
            headers = {"Authorization": f"Bearer {self.api_key}"}
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.post(f"{self.base_url}/{path.lstrip('/')}", headers=headers, json=payload)
                response.raise_for_status()
                return response.json()
        except (httpx.TimeoutException, asyncio.CancelledError):
            # Cancellation does not guarantee that provider-side generation has stopped.
            _cooldown_until = time.monotonic() + 30
            raise
        except httpx.HTTPStatusError as error:
            if error.response.status_code == 429:
                delay = 30.0
                try:
                    delay = max(delay, float(error.response.headers.get('Retry-After', '30')))
                except ValueError:
                    pass
                _cooldown_until = time.monotonic() + delay
            raise
        finally:
            _request_lock.release()
