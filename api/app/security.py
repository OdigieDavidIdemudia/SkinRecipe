"""Small production-only, per-account rate limiter."""

from __future__ import annotations

from collections import deque
import threading
import time

from fastapi import Depends, HTTPException

from .auth import AuthUser, current_user
from .config import get_settings

settings = get_settings()
_lock = threading.Lock()
_buckets: dict[str, deque[float]] = {}


def user_rate_limit(bucket: str, limit: int, window_seconds: int = 3600):
    """Limit a sensitive endpoint per signed-in account.

    Local development and tests are exempt. This is intentionally in-process:
    the MVP runs one API instance, and it still stops a single account from
    hammering the scan or payment initializer.
    """

    def dependency(user: AuthUser = Depends(current_user)) -> None:
        if settings.environment != "production":
            return
        key = f"{bucket}:{user.uid}"
        now = time.monotonic()
        cutoff = now - window_seconds
        with _lock:
            entries = _buckets.setdefault(key, deque())
            while entries and entries[0] < cutoff:
                entries.popleft()
            if len(entries) >= limit:
                raise HTTPException(
                    status_code=429,
                    detail="Too many requests. Try again later.",
                )
            entries.append(now)

    return dependency
