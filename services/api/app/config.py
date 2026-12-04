from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "MarketPilot API"
    app_env: str = "development"
    database_url: str = "sqlite:///./marketpilot.db"
    cors_origins: str = "http://localhost:5173,http://localhost:5174"
    admin_token: str = ""
    mock_ai: bool = True
    llm_api_key: str = ""
    llm_base_url: str = ""
    llm_model: str = ""
    vision_api_key: str = ""
    vision_base_url: str = ""
    vision_model: str = ""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def cors_origin_list(self) -> list[str]:
        return [item.strip() for item in self.cors_origins.split(",") if item.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()