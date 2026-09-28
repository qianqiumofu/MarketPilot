"""Shared transport only. It must not contain B/C prompts or business decisions."""
from typing import Any
import httpx


class AIClient:
    def __init__(self, *, base_url: str, api_key: str, timeout: float = 30.0):
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.timeout = timeout

    async def post_json(self, path: str, payload: dict[str, Any]) -> dict[str, Any]:
        if not self.base_url or not self.api_key:
            raise RuntimeError("AI provider is not configured; enable MOCK_AI or set API credentials")
        headers = {"Authorization": f"Bearer {self.api_key}"}
        async with httpx.AsyncClient(timeout=self.timeout) as client:
            response = await client.post(f"{self.base_url}/{path.lstrip('/')}", headers=headers, json=payload)
            response.raise_for_status()
            return response.json()