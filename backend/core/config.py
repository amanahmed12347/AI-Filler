"""Environment-driven configuration for the API and MongoDB connection."""
from __future__ import annotations

import ipaddress
import os
import re
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlparse

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
DEFAULT_MONGO_URI = "mongodb://127.0.0.1:27018/ai_filler_dev?replicaSet=aiFiller"
DEFAULT_EXTENSION_ORIGIN = "chrome-extension://npddmhiagahdmocfcpknjbachnekapck"
_LOCAL_MONGO = re.compile(
    r"^mongodb://127\.0\.0\.1:([1-9]\d{0,4})/[\w-]+\?replicaSet=[\w-]+$"
)


@dataclass(frozen=True)
class Config:
    host: str
    port: int
    frontend_origin: str
    environment: str
    mongo_uri: str
    storage_dir: Path
    allowed_hosts: frozenset[str]
    extension_origin: str


def _value(env: dict[str, str], name: str, default: str | None = None) -> str:
    value = env.get(name)
    return default if value is None else str(value).strip()


def _integer(env: dict[str, str], name: str, default: int) -> int:
    raw = _value(env, name)
    value = int(raw) if raw else default
    if value < 1 or value > 65535:
        raise ValueError(f"{name} must be a valid TCP port.")
    return value


def _validate_origin(value: str) -> str:
    parsed = urlparse(value)
    if (
        parsed.scheme not in {"http", "https"}
        or not parsed.hostname
        or parsed.path not in {"", "/"}
        or parsed.query
        or parsed.fragment
        or parsed.username
        or parsed.password
    ):
        raise ValueError("FRONTEND_ORIGIN must be an HTTP(S) origin.")
    try:
        port = parsed.port
    except ValueError as exc:
        raise ValueError("FRONTEND_ORIGIN must use a valid port.") from exc
    if port is not None and (port < 1 or port > 65535):
        raise ValueError("FRONTEND_ORIGIN must use a valid port.")
    return value.rstrip("/")


def _validate_mongo_uri(value: str, env: dict[str, str], environment: str) -> str:
    if value.startswith("mongodb+srv:"):
        if _value(env, "MONGODB_ALLOW_ATLAS").lower() != "true" or environment == "test":
            raise ValueError("Atlas requires MONGODB_ALLOW_ATLAS=true.")
        parsed = urlparse(value)
        if (
            not parsed.hostname
            or not parsed.hostname.endswith(".mongodb.net")
            or not parsed.username
            or not parsed.password
            or parsed.port is not None
            or parsed.path != "/ai_filler"
            or set(parsed.query.split("&")) - {"retryWrites=true", "w=majority", "appName=ai-filler"}
        ):
            raise ValueError("MONGODB_URI must target the dedicated Atlas ai_filler database.")
        return value

    if not value.startswith("mongodb://"):
        raise ValueError("MONGODB_URI must be a MongoDB connection string.")
    if (_value(env, "MONGODB_ALLOW_REMOTE") or "").lower() == "true":
        parsed = urlparse(value)
        if not parsed.hostname or not parsed.path.strip("/") or not parsed.query:
            raise ValueError("MONGODB_URI must name a database and replica set.")
        return value
    match = _LOCAL_MONGO.match(value)
    if not match or int(match.group(1)) > 65535:
        raise ValueError(
            "MONGODB_URI must specify a local replica set or an enabled dedicated Atlas database."
        )
    return value


def read_config(env: dict[str, str] | None = None) -> Config:
    if env is None:
        load_dotenv(BACKEND_DIR / ".env", override=False)
        env = dict(os.environ)

    host = _value(env, "HOST", "127.0.0.1")
    try:
        address = ipaddress.ip_address(host)
    except ValueError as exc:
        raise ValueError("HOST must be a loopback or wildcard IPv4 address.") from exc
    if address.version != 4 or str(address) not in {"127.0.0.1", "0.0.0.0"}:
        raise ValueError("HOST must be 127.0.0.1 or 0.0.0.0.")

    port = _integer(env, "PORT", 8082)
    frontend_origin = _validate_origin(_value(env, "FRONTEND_ORIGIN", "http://127.0.0.1:5173"))
    environment = _value(env, "DJANGO_ENV", _value(env, "NODE_ENV", "development"))
    if environment not in {"development", "test", "production"}:
        raise ValueError("DJANGO_ENV must be development, test or production.")

    mongo_uri = _value(env, "MONGODB_URI", DEFAULT_MONGO_URI)
    mongo_uri = _validate_mongo_uri(mongo_uri, env, environment)

    storage_value = _value(env, "PRIVATE_STORAGE_DIR", "../.private")
    if not storage_value or "\x00" in storage_value:
        raise ValueError("PRIVATE_STORAGE_DIR must be a valid path.")
    storage_dir = Path(storage_value)
    if not storage_dir.is_absolute():
        storage_dir = (BACKEND_DIR / storage_dir).resolve()

    hosts_raw = _value(env, "DJANGO_ALLOWED_HOSTS", host)
    allowed_hosts = frozenset(
        item.strip().lower() for item in hosts_raw.split(",") if item.strip()
    )
    if not allowed_hosts:
        raise ValueError("DJANGO_ALLOWED_HOSTS must contain at least one host.")

    return Config(
        host=host,
        port=port,
        frontend_origin=frontend_origin,
        environment=environment,
        mongo_uri=mongo_uri,
        storage_dir=storage_dir,
        allowed_hosts=allowed_hosts,
        extension_origin=_value(env, "EXTENSION_ORIGIN", DEFAULT_EXTENSION_ORIGIN),
    )


def get_config() -> Config:
    from django.conf import settings

    return settings.CONFIG
