# CogniVault local release
Use Start-CogniVault.cmd in the original decision folder. Keep the terminal open, use the URL printed by Uvicorn and stop with Ctrl+C. Each launch can use a different port. Do not run multiple copies. This is a local shared workspace. Do not expose it publicly. Keep .env and data private. The source backup is separate from database backups. Stop the backend before copying the entire data directory for backup.

## Demonstration
1. Sign in. Check that actual profit reflects completed decisions only.
2. Search ABC Retail project profit reduction. Compare the source for actual profit with the XYZ renegotiation reference.
3. Repeat within 20 seconds to see Cached. Tick Force fresh search to ask Hindsight again. This in-memory cache is per process, bank and username. A restart clears it. External updates can take up to 20 seconds to appear plus provider indexing time.
4. Simulate INR 600000 revenue, 420000 base cost, 100000 extra cost, zero fee. Revised profit should be 80000. Cover the cost to bring it back to 180000.
5. Use only approved demo data for Analyze and save. This sends details to Hindsight and saves a decision locally. Every analysis requests fresh evidence. Inspect document references. Review the recommendation manually before acting.
6. Only record real or isolated demo outcomes. Submitting a memory writes to Hindsight. Check remote state before retrying an ambiguous write. Log out when done.

## Validation
Run from original decision folder in VS Code PowerShell with the backend stopped.

    Set-Location "C:\Users\soumi\OneDrive\Documents\CogniVault\Cognivault\decision" -ErrorAction Stop
    .\.venv\Scripts\python.exe -m pytest tests -q --cov=app -o asyncio_default_fixture_loop_scope=function

The installer checks both databases read-only, backs up affected source files and runs offline tests. On failure it restores those sources. The next normal startup creates three account-table indexes. Test results do not establish production readiness. No public hosting, multi-tenant isolation or live remote load testing is included.
