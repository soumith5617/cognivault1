"""One pool and one bounded, short-lived search cache per app instance."""
from collections import OrderedDict
from contextlib import asynccontextmanager
from contextvars import ContextVar
from copy import deepcopy
from time import monotonic
import asyncio
import httpx

active = ContextVar("cv_http", default=None)


@asynccontextmanager
async def connection():
    current = active.get()
    if current is not None:
        yield current
    else:
        async with httpx.AsyncClient(timeout=httpx.Timeout(90, connect=10)) as temporary:
            yield temporary


class Recall:
    def __init__(self, ttl=20, capacity=48):
        self.ttl, self.capacity = ttl, capacity
        self.cache = OrderedDict()
        self.generation = 0
        self.locks = [asyncio.Lock() for _ in range(64)]

    def clear(self):
        self.generation += 1
        self.cache.clear()

    async def get(self, key, loader, refresh=False):
        async with self.locks[hash(key) % len(self.locks)]:
            now = monotonic()
            for old in list(self.cache):
                if self.cache[old][0] <= now:
                    del self.cache[old]
            if not refresh and key in self.cache:
                self.cache.move_to_end(key)
                return deepcopy(self.cache[key][1]), "hit"
            self.cache.pop(key, None)
            generation = self.generation
            value = await loader()
            if generation == self.generation and value.get("results"):
                self.cache[key] = (monotonic()+self.ttl, deepcopy(value))
                if len(self.cache) > self.capacity:
                    self.cache.popitem(last=False)
            return value, "miss"


async def timing(request, call_next):
    started = monotonic()
    token = active.set(getattr(request.app.state, "pool", None))
    try:
        response = await call_next(request)
        response.headers["Server-Timing"] = f"app;dur={(monotonic()-started)*1000:.1f}"
        return response
    finally:
        active.reset(token)


def select_evidence(rows, limit=12):
    """Prioritise ranked matches and diversify documents before filling spare slots."""
    chosen, later, counts = [], [], {}
    for row in rows:
        if row.get("match_reason") == "Hindsight recall":
            continue
        source = row.get("source") or row.get("memory_id")
        if source and counts.get(source, 0) >= 3:
            later.append(row)
        else:
            chosen.append(row)
            counts[source] = counts.get(source, 0)+1
    return (chosen+later)[:limit]
