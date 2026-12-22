"""Application configuration loaded from environment variables."""

from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


REPO_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """Runtime settings for The Tribunal backend."""

    app_name: str = "The Tribunal API"
    app_env: str = "development"
    database_url: str = "sqlite:///./tribunal_local.db"
    session_secret: str = "dev-only-change-before-production"
    invite_code: str = ""
    cors_origins: str = "http://localhost:5173"
    data_dir: Path = REPO_ROOT / "data"
    max_sessions_per_user: int = 100

    # Server-side provider credentials (never exposed in API responses)
    aicredits_api_key: str = ""
    aicredits_base_url: str = "https://api.aicredits.in/v1"
    aicredits_advocate_models: str = ""
    aicredits_judge_models: str = ""
    openai_api_key: str = ""
    anthropic_api_key: str = ""
    gemini_api_key: str = ""
    openrouter_api_key: str = ""

    model_config = SettingsConfigDict(
        env_file=(REPO_ROOT / ".env", ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> list[str]:
        """Parse comma-separated CORS origins."""
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @staticmethod
    def _parse_model_ids(value: str) -> list[str]:
        return [item.strip().removeprefix("aicredits/") for item in value.split(",") if item.strip()]

    @property
    def configured_advocate_models(self) -> list[str]:
        return self._parse_model_ids(self.aicredits_advocate_models)

    @property
    def configured_judge_models(self) -> list[str]:
        return self._parse_model_ids(self.aicredits_judge_models)


settings = Settings()
