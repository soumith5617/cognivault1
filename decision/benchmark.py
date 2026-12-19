import getpass
import time
import statistics

import httpx

port = int(input("Enter running backend port (e.g. 49818): "))

base = f"http://127.0.0.1:{port}"

username = input("Username: ").strip().lower()
password = getpass.getpass("Password: ")

print("\n" + "=" * 58)
print("COGNIVAULT PERFORMANCE BENCHMARK")
print("=" * 58)

with httpx.Client(
    base_url=base,
    headers={"X-CV-Request": "1"},
    timeout=210,
    trust_env=False,
) as client:

    login = client.post(
        "/auth/login",
        json={"name": username, "password": password},
    )

    del password

    if login.status_code != 200:
        raise SystemExit(
            f"Login failed: HTTP {login.status_code}"
        )

    print("\n[PASS] Authentication")

    try:

        endpoints = [
            "/api/health",
            "/api/dashboard",
            "/api/decisions",
            "/api/risks",
            "/api/learning/stats",
        ]

        print("\nAPI PERFORMANCE")
        print("-" * 58)

        for endpoint in endpoints:
            timings = []

            for _ in range(5):
                start = time.perf_counter()
                response = client.get(endpoint)
                elapsed = (time.perf_counter() - start) * 1000

                response.raise_for_status()
                timings.append(elapsed)

            print(
                f"{endpoint:<28}"
                f"Average: {statistics.mean(timings):.2f} ms"
            )

        print("\nHINDSIGHT PERFORMANCE")
        print("-" * 58)

        query = "ABC Retail project profit reduction"

        timings = []
        states = []

        for label, refresh in [
            ("First live search", True),
            ("Cached search", False),
            ("Forced fresh search", True),
        ]:

            start = time.perf_counter()

            response = client.post(
                "/api/memory/search",
                json={
                    "query": query,
                    "refresh": refresh,
                },
            )

            elapsed = (time.perf_counter() - start) * 1000

            response.raise_for_status()

            data = response.json()

            state = response.headers.get(
                "X-CV-Cache", "unknown"
            )

            timings.append(elapsed)
            states.append(state)

            print(f"\n{label}")
            print(f"Response time: {elapsed:.2f} ms")
            print(f"Cache status: {state}")
            print(f"Retrieved: {data.get('retrieved')}")
            print(f"Grouped results: {data.get('count')}")

        if states == ["miss", "hit", "miss"]:

            improvement = (
                1 - timings[1] / timings[0]
            ) * 100

            print("\n[PASS] Cache behaviour")

            print(
                f"Observed latency reduction: "
                f"{improvement:.2f}%"
            )

        else:
            print("\n[CHECK] Unexpected cache behaviour")

        print("\nFINANCIAL VALIDATION")
        print("-" * 58)

        response = client.post(
            "/api/financial-analysis",
            json={
                "client": "XYZ Solutions",
                "description": "Additional requirements",
                "revenue": 600000,
                "base_cost": 420000,
                "additional_cost": 100000,
                "additional_fee": 0,
            },
        )

        response.raise_for_status()

        financial = response.json()

        expected = {
            "original_profit": 180000,
            "revised_profit": 80000,
            "profit_reduction_percentage": 55.56,
            "fee_to_preserve_margin": 142858,
            "risk_level": "HIGH",
        }

        for key, value in expected.items():
            actual = financial.get(key)
            status = "PASS" if actual == value else "FAIL"
            print(f"[{status}] {key}: {actual}")

        print("\n" + "=" * 58)
        print("BENCHMARK COMPLETED")
        print("=" * 58)

    finally:
        client.post("/auth/logout")
