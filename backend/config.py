from __future__ import annotations

import os


class Config:
    SUPABASE_URL = os.environ.get("SUPABASE_URL", "")
    SUPABASE_SERVICE_ROLE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
    SUPABASE_JWKS_URL = os.environ.get(
        "SUPABASE_JWKS_URL",
        f"{SUPABASE_URL}/auth/v1/.well-known/jwks.json" if SUPABASE_URL else "",
    )
    SUPABASE_ISSUER = os.environ.get(
        "SUPABASE_ISSUER", f"{SUPABASE_URL}/auth/v1" if SUPABASE_URL else ""
    )
    SUPABASE_JWT_AUDIENCE = os.environ.get("SUPABASE_JWT_AUDIENCE", "authenticated")
    FRONTEND_ORIGIN = os.environ.get("FRONTEND_ORIGIN", "http://localhost:3000")
    GMAIL_SMTP_HOST = os.environ.get("GMAIL_SMTP_HOST", "smtp.gmail.com")
    GMAIL_SMTP_PORT = int(os.environ.get("GMAIL_SMTP_PORT", "587"))
    GMAIL_SMTP_USER = os.environ.get("GMAIL_SMTP_USER", "")
    GMAIL_SMTP_APP_PASSWORD = os.environ.get("GMAIL_SMTP_APP_PASSWORD", "")
    EMAIL_FROM_NAME = os.environ.get("EMAIL_FROM_NAME", "TaskFlow")

    @classmethod
    def validate(cls) -> None:
        required_values = {
            "SUPABASE_URL": cls.SUPABASE_URL,
            "SUPABASE_SERVICE_ROLE_KEY": cls.SUPABASE_SERVICE_ROLE_KEY,
            "SUPABASE_JWKS_URL": cls.SUPABASE_JWKS_URL,
            "SUPABASE_ISSUER": cls.SUPABASE_ISSUER,
        }

        missing = [key for key, value in required_values.items() if not value]
        if missing:
            raise RuntimeError(f"Missing required configuration: {', '.join(missing)}")
