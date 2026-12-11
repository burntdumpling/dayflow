from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://organizer:organizer@localhost:5432/organizer"
    secret_key: str = "change-me-in-production"
    access_token_minutes: int = 720
    remember_token_days: int = 30

    frontend_url: str = "http://localhost:5173"
    cors_origins: str = "http://localhost:5173,http://localhost:8080"

    mail_backend: Literal["console", "smtp", "memory"] = "console"
    mail_from: str = "noreply@organizer.local"
    smtp_host: str = "localhost"
    smtp_port: int = 1025
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_tls: bool = False

    sharing_enabled: bool = False
    require_email_verification: bool = False
    max_failed_logins: int = 5
    lockout_minutes: int = 15
    trash_retention_days: int = 30

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
