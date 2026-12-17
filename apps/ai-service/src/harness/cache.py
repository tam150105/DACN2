import time
from typing import Any, Dict, Optional, Tuple


class PromptCache:
    """
    Layer 6 (PROMPT_CACHE): Caches static shop policy & compiled system prompts
    per `(scope, shopId, role)` to avoid redundant DB lookups and reduce latency.
    """

    def __init__(self, ttl_seconds: int = 300) -> None:
        self.ttl_seconds = ttl_seconds
        self._store: Dict[str, Tuple[float, Any]] = {}

    def get(self, key: str) -> Optional[Any]:
        entry = self._store.get(key)
        if not entry:
            return None
        expires_at, value = entry
        if time.time() > expires_at:
            self._store.pop(key, None)
            return None
        return value

    def set(self, key: str, value: Any) -> None:
        self._store[key] = (time.time() + self.ttl_seconds, value)

    def clear(self) -> None:
        self._store.clear()


prompt_cache = PromptCache(ttl_seconds=300)
