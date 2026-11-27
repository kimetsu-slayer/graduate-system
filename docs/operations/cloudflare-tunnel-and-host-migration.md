# Cloudflare Tunnel Troubleshooting & Single-Node Host Migration Runbook

- **System:** EARIST Graduate School Information System (GS-IS)
- **Scope:** Single-node Windows deployment behind Cloudflare Tunnel (`cloudflared`), intermittent `502 Bad Gateway` diagnosis, and transferring a complete local host (database + private document storage) to another machine.

---

## 1. Recommended Cloudflare Tunnel Public Hostname Configuration

When exposing a single-node Windows host through Cloudflare Zero Trust Tunnel (`Networks -> Tunnels`), bind both public hostnames to explicit IPv4 loopback (`127.0.0.1`) rather than `localhost`:

| Public Hostname | Service Type | Origin URL | Purpose |
| --- | --- | --- | --- |
| `graduate.earist.app` | `HTTP` | `http://127.0.0.1:3000` | Next.js frontend (`next start`) |
| `api.earist.app` | `HTTP` | `http://127.0.0.1:5000` | Express backend (`node dist/index.js`) + Defense Socket.IO |

### Why `127.0.0.1` instead of `localhost`
On Windows, `localhost` resolves to both IPv6 (`::1`) and IPv4 (`127.0.0.1`). If a service binds only to one address family, alternating DNS resolution can produce intermittent `502 Bad Gateway` errors. Explicit `127.0.0.1` eliminates loopback family ambiguity.

Also verify in **Cloudflare DNS -> Records** that both `graduate` and `api` `CNAME` records point to the **same** active `<tunnel-id>.cfargotunnel.com` target.

---

## 2. Diagnosing Intermittent `502 Bad Gateway` Errors

### Symptom
- The site loads on one device or initial load, then intermittently returns **Cloudflare Error 502 (Bad Gateway)** on reload or concurrent asset fetches.
- Local probes to `http://127.0.0.1:3000/` and `http://127.0.0.1:5000/api/health` succeed with `200 OK`.

### Step 1 — Verify Local Services Are Healthy
Run on the active host machine:

```powershell
# Confirm ports 3000 and 5000 are listening
netstat -ano | Select-String ":3000|:5000"

# Confirm local origin responds cleanly
(Invoke-WebRequest "http://127.0.0.1:3000/" -UseBasicParsing -TimeoutSec 5).StatusCode
(Invoke-WebRequest "http://127.0.0.1:5000/api/health" -UseBasicParsing -TimeoutSec 5).StatusCode
```

### Step 2 — Check Local `cloudflared` Metrics for Connector Split
`cloudflared` exposes a local Prometheus metrics endpoint (commonly on `127.0.0.1:20241`; check `netstat -ano | Select-String "<cloudflared-pid>"` to confirm the exact port):

```powershell
$before = ((Invoke-WebRequest "http://127.0.0.1:20241/metrics" -UseBasicParsing).Content -split "`n" |
  Select-String "^cloudflared_tunnel_(total_requests|request_errors)").Line
Write-Host "BEFORE:" $before

1..6 | ForEach-Object {
  try {
    $r = Invoke-WebRequest "https://api.earist.app/api/health" -UseBasicParsing -TimeoutSec 5
    Write-Host "API #$_ : $($r.StatusCode)"
  } catch {
    Write-Host "API #$_ : ERR $($_.Exception.Response.StatusCode.value__)"
  }
}

$after = ((Invoke-WebRequest "http://127.0.0.1:20241/metrics" -UseBasicParsing).Content -split "`n" |
  Select-String "^cloudflared_tunnel_(total_requests|request_errors)").Line
Write-Host "AFTER:" $after
```

**Interpretation:**
- **Public URL returns `502`, while local `total_requests` and `request_errors` do NOT increment:** Traffic is being routed to a **second `cloudflared` connector** running on another machine that shares the same tunnel token (where ports `3000`/`5000` are stopped), OR the DNS `CNAME` points to a stale tunnel.
- **Public URL returns `502` and local `request_errors` DOES increment:** This host's `cloudflared` received the request but failed to reach the local origin (`3000`/`5000` stopped, wrong port, or `https://` configured instead of `http://`).

### Step 3 — Resolve Duplicate Tunnel Connectors
Open **Cloudflare Dashboard -> Networking -> Tunnels -> `<tunnel-name>` -> Connectors** and compare each connector's `Hostname` against `hostname` on the active host.

- **If you have access to the unintended host:** Stop and disable its `Cloudflared` service from an Administrator PowerShell window (deleting a connector in the UI alone is temporary because an active Windows service automatically reconnects):
  ```powershell
  Stop-Service Cloudflared
  Set-Service Cloudflared -StartupType Disabled
  ```
- **If you do not have access to the unintended host:** Create a new tunnel (or rotate the token), move the `graduate.earist.app` and `api.earist.app` public hostnames to the new tunnel, and reinstall the `cloudflared` service on the single authoritative host only.

### Step 4 — Verify Under Concurrent Load
Confirm zero `502` responses across concurrent requests:

```powershell
$jobs = 1..12 | ForEach-Object {
  Start-Job -ScriptBlock {
    param($i)
    try {
      $fe = (Invoke-WebRequest "https://graduate.earist.app/" -UseBasicParsing -TimeoutSec 10).StatusCode
      $api = (Invoke-WebRequest "https://api.earist.app/api/health" -UseBasicParsing -TimeoutSec 10).StatusCode
      "Burst #$i : FE=$fe | API=$api"
    } catch {
      "Burst #$i : ERR $($_.Exception.Message)"
    }
  } -ArgumentList $_
}
$jobs | Wait-Job | Receive-Job
$jobs | Remove-Job
```

---

## 3. Single-Node Host Migration Runbook (PC to Laptop / Replacement Host)

Because GS-IS stores managed private files **outside** the application release directory (`UPLOAD_DIR`), migrating a working host requires moving **both** the MySQL database and the private storage directory together (see also `docs/operations/storage-backup-restore.md`).

### Phase 1 — Export from Source Host
1. **Export MySQL database** (preserves users, 16 programs, curricula, imported exam questions/revisions, COR records, defense records, and repository entries):
   ```powershell
   New-Item -ItemType Directory -Force -Path ".\migration-bundle"
   mysqldump -u <db_user> -p --routines --triggers --single-transaction graduate_system > ".\migration-bundle\graduate_system.sql"
   ```
2. **Copy private managed storage** (`UPLOAD_DIR`, including `exam-media/`, `cor/`, `manuscripts/`, `evidence/`, `repository/`, and `plagiarism-reports/`):
   ```powershell
   Copy-Item -Path "..\graduate-private-storage" -Destination ".\migration-bundle\graduate-private-storage" -Recurse -Force
   ```
3. **Copy local environment templates / configs** securely (never commit `.env` files to Git).

### Phase 2 — Import & Configure on Target Host
Prerequisites on target host: **Node.js >= 22.13.0**, **MySQL 8+ / MariaDB**, **Git** (plus **Ollama** with `qwen2.5:7b` if local LLM features are enabled).

1. **Clone/pull `main`** into the target directory and place `graduate-private-storage` at the path expected by `UPLOAD_DIR` (e.g., `../../graduate-private-storage/uploads` relative to `backend/`).
2. **Update environment variables for the target host:**
   - In `frontend/.env`, if running locally without a Cloudflare Tunnel on the target machine:
     ```env
     BACKEND_API_URL="http://localhost:5000"
     NEXT_PUBLIC_BACKEND_API_URL="http://localhost:5000"
     ```
     *(Because `NEXT_PUBLIC_*` is inlined into the client bundle at build time, always run `npm run build` after changing `NEXT_PUBLIC_BACKEND_API_URL`.)*
   - In `backend/.env`, verify `DATABASE_URL`, `UPLOAD_DIR`, `FRONTEND_URL`, and `APP_PUBLIC_URL`.
3. **Restore the database dump:**
   ```powershell
   mysql -u <db_user> -p -e "DROP DATABASE IF EXISTS graduate_system; CREATE DATABASE graduate_system CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
   cmd /c "mysql -u <db_user> -p graduate_system < "".\migration-bundle\graduate_system.sql"""
   ```
4. **Install dependencies, sync Prisma, and build:**
   ```powershell
   # Backend
   cd backend
   npm ci --legacy-peer-deps
   npx prisma generate
   npx prisma migrate deploy
   npm run build

   # Frontend
   cd ..\frontend
   npm ci
   npm run build
   ```
5. **Start both processes and verify:**
   ```powershell
   # Terminal 1 (backend/)
   npm start

   # Terminal 2 (frontend/)
   npm start

   # Terminal 3 (verification)
   Invoke-RestMethod "http://localhost:5000/api/health"
   (Invoke-WebRequest "http://localhost:3000/login" -UseBasicParsing).StatusCode
   ```

> **Note on Defense / Rehearsal Seeding:** If migrating with a different drive letter or directory root, re-run the standalone defense seeder (`npx ts-node --transpile-only prisma/seed-defense.ts --fresh`) after import or run `npm run storage:readiness` from `backend/` to verify zero missing objects and valid checksums.
