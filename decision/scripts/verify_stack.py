import importlib
import sys

print("=" * 65)
print("COGNIVAULT 4.0 - TECHNOLOGY STACK VERIFICATION")
print("=" * 65)

packages = {
    "FastAPI": "fastapi",
    "Uvicorn": "uvicorn",
    "HTTPX": "httpx",
    "Pydantic": "pydantic",
    "SQLite": "sqlite3",
    "Groq": "groq",
    "Tenacity": "tenacity",
    "Pytest": "pytest",
    "Pytest Asyncio": "pytest_asyncio",
    "Pytest Coverage": "pytest_cov",
    "ReportLab": "reportlab",
    "RapidFuzz": "rapidfuzz",
    "Multipart": "python_multipart"
}

passed = 0

for name, module in packages.items():
    try:
        importlib.import_module(module)
        print(f"[PASS] {name}")
        passed += 1
    except Exception as error:
        print(f"[FAIL] {name}: {error}")

print("-" * 65)

print("Python:", sys.version.split()[0])
print("Passed:", passed)
print("Failed:", len(packages) - passed)

if passed == len(packages):
    print("\nTECHNOLOGY STACK READY")
else:
    print("\nSOME DEPENDENCIES REQUIRE ATTENTION")
    sys.exit(1)
