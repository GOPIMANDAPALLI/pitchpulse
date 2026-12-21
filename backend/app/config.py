from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = "sqlite+aiosqlite:///./pitchpulse.db"
    alembic_database_url: str = ""

    jwt_secret: str = "dev-secret-change-in-production-pitchpulse-2026"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 10080

    admin_email: str = ""
    admin_password: str = ""
    admin_name: str = "Match Admin"

    demo_match_id: str = "demo"
    simulator_interval_seconds: float = 2.5
    overs_per_innings: int = 5
    simulator_enabled: bool = True

    llm_provider: str = "mock"  # mock | openai | gemini
    llm_api_key: str = ""
    llm_model: str = "gpt-4o-mini"
    llm_timeout_seconds: float = 8.0
    llm_max_retries: int = 2

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def sync_database_url(self) -> str:
        if self.alembic_database_url:
            return self.alembic_database_url
        url = self.database_url
        if url.startswith("postgresql+asyncpg://"):
            return url.replace("postgresql+asyncpg://", "postgresql+psycopg://", 1)
        if url.startswith("sqlite+aiosqlite://"):
            return url.replace("sqlite+aiosqlite://", "sqlite://", 1)
        return url


@lru_cache
def get_settings() -> Settings:
    return Settings()
