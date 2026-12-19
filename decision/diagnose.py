import asyncio
import httpx
from app.services.hindsight import API_KEY, BANK_ID, API_URL

async def diagnose():
    print("=== CogniVault API Diagnostics ===")
    print("API URL:", API_URL)
    print("Bank ID:", repr(BANK_ID))
    print("API Key configured:", bool(API_KEY))
    print("API Key length:", len(API_KEY))
    print("Placeholder detected:", API_KEY == "YOUR_ACTUAL_API_KEY")
    print("Extra Bearer prefix:", API_KEY.lower().startswith("bearer "))

    headers = {
        "Authorization": f"Bearer {API_KEY}",
        "Content-Type": "application/json"
    }

    async with httpx.AsyncClient(timeout=30) as client:

        response = await client.get(
            f"{API_URL}/v1/default/banks",
            headers=headers
        )

        print("\nBank List Status:", response.status_code)

        if response.status_code == 200:
            data = response.json()
            print("Available Memory Banks:")

            for bank in data.get("banks", []):
                print("-", bank.get("bank_id"))
        else:
            print("Bank access denied")

        response = await client.post(
            f"{API_URL}/v1/default/banks/{BANK_ID}/memories/recall",
            headers=headers,
            json={
                "query": "ABC Retail",
                "max_tokens": 1024
            }
        )

        print("\nRecall Status:", response.status_code)

        if response.status_code == 200:
            print("Recall working successfully")
            print("Memories:", len(response.json().get("results", [])))
        else:
            print("Response type:", response.headers.get("content-type"))
            try:
                error = response.json()
                message = str(error.get("detail", error.get("message", "Access denied")))
                if API_KEY:
                    message = message.replace(API_KEY, "[REDACTED]")
                print("Error:", message[:300])
            except ValueError:
                print("Non-JSON error response")

asyncio.run(diagnose())
