"""Owned by C: conversation/tool decisions only. It never receives raw image bytes."""
from abc import ABC, abstractmethod
from typing import Any


class LLMProvider(ABC):
    @abstractmethod
    async def decide(self, *, messages: list[dict[str, str]], tools: list[dict[str, Any]]) -> dict[str, Any]:
        raise NotImplementedError


class MockLLMProvider(LLMProvider):
    async def decide(self, *, messages: list[dict[str, str]], tools: list[dict[str, Any]]) -> dict[str, Any]:
        return {"mode": "rule_fallback", "message_count": len(messages), "available_tools": len(tools)}