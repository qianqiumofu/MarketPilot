"""Administrator-configured guidance for the shopper model."""
import json
from uuid import uuid4

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field

from ...data import _connect
from .router import router


class Skill(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    name: str = Field(min_length=1, max_length=80)
    triggers: str = Field(min_length=1, max_length=300)
    instructions: str = Field(min_length=1, max_length=3000)
    source: str = Field(default="", max_length=500)
    enabled: bool = True


def read_skills(db):
    db.execute("CREATE TABLE IF NOT EXISTS agent_skills(id TEXT PRIMARY KEY, value TEXT NOT NULL)")
    return [{"id": row["id"], **Skill.model_validate_json(row["value"]).model_dump()}
            for row in db.execute("SELECT id,value FROM agent_skills ORDER BY rowid")]


@router.get("/skills")
def list_skills():
    with _connect() as db:
        return read_skills(db)


@router.post("/skills", status_code=201)
def create_skill(skill: Skill):
    with _connect() as db:
        db.execute("BEGIN IMMEDIATE")
        if len(read_skills(db)) >= 30:
            raise HTTPException(409, "最多保存 30 项技能")
        skill_id = uuid4().hex
        db.execute("INSERT INTO agent_skills VALUES (?,?)", (skill_id, skill.model_dump_json()))
    return {"id": skill_id, **skill.model_dump()}


@router.put("/skills/{skill_id}")
def update_skill(skill_id: str, skill: Skill):
    with _connect() as db:
        read_skills(db)
        if not db.execute("UPDATE agent_skills SET value=? WHERE id=?", (skill.model_dump_json(), skill_id)).rowcount:
            raise HTTPException(404, "技能不存在")
    return {"id": skill_id, **skill.model_dump()}


@router.delete("/skills/{skill_id}", status_code=204)
def delete_skill(skill_id: str):
    with _connect() as db:
        read_skills(db)
        if not db.execute("DELETE FROM agent_skills WHERE id=?", (skill_id,)).rowcount:
            raise HTTPException(404, "技能不存在")


def skill_guidance(message: str) -> str:
    message = message.casefold()
    selected = []
    for skill in list_skills():
        keywords = skill["triggers"].replace("，", ",").split(",")
        if skill["enabled"] and any(word.strip() and word.strip().casefold() in message for word in keywords):
            selected.append({key: skill[key] for key in ("name", "instructions")})
        if len(selected) == 3:
            break
    if not selected:
        return ""
    return "\n匹配的管理员流程技能（仅在符合上述规则时使用，不执行代码或外部请求）："+json.dumps(selected, ensure_ascii=False)
