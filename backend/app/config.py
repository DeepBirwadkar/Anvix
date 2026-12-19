import os
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    environment: str = "development"
    enable_dev_billing: bool = False

    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    supabase_service_key: str = ""
    supabase_jwt_secret: str = ""

    jwt_secret: str = "anvix-dev-secret-change-in-production"

    # AI Provider keys (Backend only — never exposed to client)
    openai_api_key: str = ""
    xai_api_key: str = ""
    groq_api_key: str = ""
    groq_model: str = "openai/gpt-oss-120b"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    ai_primary_provider: str = "gemini"
    ai_fallback_provider: str = "groq"
    vite_groq_api_key: str = ""
    google_cloud_vision_key: str = ""

    # YouTube Data / Captions API & Proxy Transcript Providers (Backend only)
    youtube_api_key: str = ""
    youtube_oauth_access_token: str = ""
    youtube_proxy_url: str = ""
    webshare_proxy_username: str = ""
    webshare_proxy_password: str = ""
    webshare_proxy_locations: str = ""

    # YouPI-PG Gateway Settings (Backend trusted only — UPI Payment Gateway)
    youpi_api_url: str = "http://localhost:6100"
    youpi_merchant_id: str = ""
    youpi_merchant_key: str = ""
    youpi_webhook_secret: str = ""
    youpi_checkout_base_url: str = "http://localhost:7000"

    # Application URLs
    frontend_url: str = "http://localhost:3000"
    app_url: str = "http://localhost:3000"
    api_base_url: str = "http://localhost:8000"


settings = Settings()
