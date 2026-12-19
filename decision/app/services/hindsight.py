import asyncio
import logging
import os
from pathlib import Path
from urllib.parse import quote

import httpx
from dotenv import load_dotenv
from app.services.runtime import connection

BASE_DIR = Path(__file__).resolve().parents[2]

load_dotenv(BASE_DIR / ".env", encoding="utf-8-sig")

API_URL = "https://api.hindsight.ai"
API_KEY = os.getenv("HINDSIGHT_API_KEY", "").strip()
BANK_ID = os.getenv("HINDSIGHT_BANK_ID", "Cognivault")


logger = logging.getLogger(__name__)


class InvalidResponse(httpx.HTTPError):
    """An upstream response cannot be used safely."""


def validate(endpoint, data):
    if not isinstance(data, dict) or data.get("success") is False:
        raise InvalidResponse("Invalid or rejected response")
    if endpoint == "memories/recall":
        items = data.get("results")
        if not isinstance(items, list) or any(
            not isinstance(item, dict) or not isinstance(item.get("text"), str)
            for item in items
        ):
            raise InvalidResponse("Invalid recall results")
    if endpoint == "reflect":
        text = data.get("text")
        if not isinstance(text, str) or not text.strip():
            raise InvalidResponse("Invalid recommendation")
    return data


async def hindsight_request(endpoint, payload):
    if not API_KEY:
        raise InvalidResponse("Hindsight API key is missing")

    bank = quote(BANK_ID, safe="")
    url = f"{API_URL}/v1/default/banks/{bank}/{endpoint}"

    headers = {"Authorization": f"Bearer {API_KEY}", "Content-Type": "application/json"}

    attempts = 2 if endpoint == "memories/recall" else 1
    async with connection() as client:
        for attempt in range(attempts):
            try:
                response = await client.post(url, headers=headers, json=payload)
                response.raise_for_status()
            except (
                httpx.TimeoutException,
                httpx.NetworkError,
                httpx.HTTPStatusError,
            ) as exc:
                transient = not isinstance(
                    exc, httpx.HTTPStatusError
                ) or exc.response.status_code in (502, 503, 504)
                if not transient or attempt + 1 == attempts:
                    raise
                logger.warning(
                    "hindsight_retry endpoint=%s reason=%s",
                    endpoint,
                    type(exc).__name__,
                )
                await asyncio.sleep(0.25)
                continue
            try:
                data = response.json()
            except ValueError as exc:
                raise InvalidResponse("Invalid JSON") from exc
            return validate(endpoint, data)


async def recall_memory(query):
    return await hindsight_request(
        "memories/recall", {"query": query, "max_tokens": 4096}
    )


async def reflect_memory(query):
    return await hindsight_request("reflect", {"query": query})


async def retain_memory(content, document_id):
    return await hindsight_request(
        "memories", {"items": [{"content": content, "document_id": document_id}]}
    )
