from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="NOVA_", extra="ignore")

    app_name: str = "NOVA Backend"
    environment: str = "development"
    api_prefix: str = "/api/v1"
    database_url: str = "postgresql+psycopg://nova:nova@localhost:5432/nova"
    jwt_secret: str = "CHANGE_THIS_TO_A_LONG_RANDOM_SECRET"
    access_token_minutes: int = 15
    refresh_token_days: int = 30
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]
    dev_show_otp: bool = True

    # Standard text/multimodal model. Keep the user's configured primary model;
    # the fallback list is only attempted for transient/model availability errors.
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    gemini_fallback_models: list[str] = ["gemini-4-neon", "gemini-helium", "gemini-3.8-flash"]
    gemini_live_model: str = "gemini-live-1"
    gemini_live_voice: str = "Charon"
    gemini_live_enabled: bool = True
    nova_max_history_messages: int = 12
    gemini_max_tool_rounds: int = 5

    # Local-only Windows Desktop Agent.
    desktop_agent_url: str = "http://127.0.0.1:8765"
    desktop_agent_token: str = ""
    desktop_agent_timeout_seconds: float = 15.0

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_origins(cls, value):
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        return value

    @field_validator("gemini_fallback_models", mode="before")
    @classmethod
    def parse_fallback_models(cls, value):
        if isinstance(value, str):
            import json
            try:
                decoded = json.loads(value)
                if isinstance(decoded, list):
                    return decoded
            except ValueError:
                pass
            return [item.strip() for item in value.split(",") if item.strip()]
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
