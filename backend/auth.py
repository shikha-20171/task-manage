from __future__ import annotations

from functools import wraps
from typing import Any, Callable

import requests
from flask import Request, g, jsonify, request
from jose import jwt

from backend.config import Config
from backend.supabase_client import get_supabase

_jwks_cache: dict[str, Any] | None = None


def _load_jwks() -> dict[str, Any]:
    global _jwks_cache

    if _jwks_cache is None:
        response = requests.get(Config.SUPABASE_JWKS_URL, timeout=10)
        response.raise_for_status()
        _jwks_cache = response.json()

    return _jwks_cache


def _extract_token(incoming_request: Request) -> str:
    header = incoming_request.headers.get("Authorization", "")
    if not header.startswith("Bearer "):
        raise ValueError("Missing bearer token.")
    return header.replace("Bearer ", "", 1)


def _verify_token(token: str) -> dict[str, Any]:
    jwks = _load_jwks()
    unverified_header = jwt.get_unverified_header(token)
    key = next((item for item in jwks["keys"] if item["kid"] == unverified_header["kid"]), None)

    if key is None:
        raise ValueError("Unknown token signing key.")

    return jwt.decode(
        token,
        key,
        algorithms=[unverified_header["alg"]],
        audience=Config.SUPABASE_JWT_AUDIENCE,
        issuer=Config.SUPABASE_ISSUER,
    )


def _get_profile(user_id: str) -> dict[str, Any]:
    supabase = get_supabase()
    response = (
        supabase.table("profiles")
        .select("id,email,full_name,avatar_url")
        .eq("id", user_id)
        .limit(1)
        .execute()
    )

    if not response.data:
        raise ValueError("User profile not found.")

    return response.data[0]


def require_auth(view: Callable[..., Any]) -> Callable[..., Any]:
    @wraps(view)
    def wrapped(*args: Any, **kwargs: Any):
        try:
            token = _extract_token(request)
            claims = _verify_token(token)
            profile = _get_profile(claims["sub"])
        except Exception as error:  # noqa: BLE001
            return jsonify({"error": str(error)}), 401

        g.user_id = claims["sub"]
        g.claims = claims
        g.profile = profile
        return view(*args, **kwargs)

    return wrapped

