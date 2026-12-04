# Local-first testing

We test every change locally before it reaches the live Render API or Firebase
Hosting. Production is only updated after the local build, tests and the manual
flow have passed.

## 1. Start the local API

From the repository root:

```powershell
.venv\Scripts\python.exe -m uvicorn api.app.main:app --host 127.0.0.1 --port 8000 --reload
```

Local mode uses the process-local store and a debug identity, so it does not
write to Neon and does not call Paystack.

## 2. Start the local web app

Keep `web/.env.development.local` on your machine (it is ignored by Git) with
the public Firebase values and `VITE_API_URL=` so Vite proxies `/api` to
`http://127.0.0.1:8000`.

```powershell
cd web
npm.cmd run dev -- --port 5173 --strictPort
```

Open <http://localhost:5173>.

## 3. Verify before deploying

```powershell
.venv\Scripts\python.exe -m pytest -q
cd web
npm.cmd run build
```

Then check the changed flow in the browser at mobile and desktop widths. For
payment changes, use test keys or a local demo unlock, never a live charge.

## 4. Production deploy

Only after explicit approval:

- Push the commit for the Render API.
- Run `firebase deploy --only hosting:fy --project skinrecipe-92604`.
- Re-check `/health`, the changed screen and the relevant API route on the live
  site.
