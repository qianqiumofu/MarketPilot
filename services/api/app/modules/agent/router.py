from ..settings.capabilities import require_capability
from fastapi import APIRouter
from ...schemas import AgentChatRequest, AgentChatResponse
from .service import handle_chat

router = APIRouter(tags=["C - agent"])

@router.post("/agent/chat", response_model=AgentChatResponse, dependencies=[require_capability('chat'), require_capability('recommendations')])
def chat(payload: AgentChatRequest):
    return handle_chat(payload)
