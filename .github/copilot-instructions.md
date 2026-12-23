# Copilot Instructions

## Project overview

- This is a desktop-first boat shop management app with a Python FastAPI backend and a React 18 + TypeScript frontend built with Vite.
- Backend entry point and API routes are in `backend/main.py`; SQLAlchemy models are in `backend/models.py`, database configuration is in `backend/database.py`, Pydantic schemas are in `backend/schemas.py`, and PDF invoice generation is in `backend/invoice_generator.py`.
- The backend reads `DATABASE_URL` from the environment and defaults to PostgreSQL. The packaged Electron app sets it to a SQLite database in the user's application data folder. The frontend is served by Vite in development and bundled for Electron in production.
- The frontend calls the API through `frontend/src/api.ts` (Axios). Vite proxies `/api` to the local backend during development.
- Electron's main process is `frontend/electron/main.ts`; `frontend/electron/preload.ts` exposes the renderer-facing APIs through `contextBridge` and IPC. Keep privileged Node/Electron APIs in the main process and expose only the required, narrow preload methods.
- Document scanning goes through `frontend/src/utils/scanSupplierInvoice.ts`, which calls the backend `/api/invoice-vision/extract` endpoint (local Ollama vision model, `backend/invoice_vision.py`); document classification and supplier-specific parsers are alongside it in `frontend/src/utils/`.

## Rules for changes

- Before changing database fields or adding a column, inspect the existing SQLAlchemy models, the startup schema adjustments in `backend/main.py`, and the actual existing schema/data. Keep schema changes safe for existing installs and account for both SQLite desktop data and configured PostgreSQL databases; do not assume `create_all` updates existing tables.
- Keep backend routes, Pydantic request/response schemas, and corresponding frontend types/API calls consistent.
- Keep Electron renderer access behind the existing preload bridge; do not expose raw `ipcRenderer`, Node APIs, or unrestricted IPC to the renderer.
- Keep document scanning and parsing local (Ollama on this machine). Treat scanner/parser output as suggestions that users must review before importing; do not silently save uncertain extracted values.
- Preserve existing user data and behavior. Surface failures rather than silently ignoring them, especially for database updates, imports, and document processing.
- Follow the surrounding TypeScript/Python style and keep changes focused. Avoid editing generated output, dependencies, virtual environments, or packaged build artifacts (`node_modules`, `dist`, `dist-electron`, `backend/venv`).
- For user-visible changes (new features, behavior changes, notable fixes), add a concise bullet to the entry for the current `frontend/package.json` version in `frontend/src/releaseNotes.ts` (create the entry if missing). It drives the one-time "What's New" popup after an update. Skip internal refactors, tests, and docs-only changes.
- Releases: the `frontend/package.json` version, the GitHub tag `vX.Y.Z`, and the `releaseNotes.ts` entry must match; the auto-updater and What's New popup depend on it.
- Everything the app needs must be packageable into the single Windows installer distributed on GitHub. New runtime dependencies, models, or assets must be bundled (like the backend prepared by `frontend/scripts/prepare-electron-backend.ps1`) or set up by the app itself (like the Ollama scanner setup), not require a manual install.
- Treat Ollama output as untrusted: parsing in `backend/invoice_vision.py` must tolerate fenced JSON, missing/null optional fields, extra keys, and numeric strings, and must log the raw response when validation fails.
- Before changing the Ollama prompt or extraction schema, re-test previously scannable sample documents (such as `742464.pdf`) so existing scans do not regress.
- Engine serial numbers are optional. Do not add required or unique constraints that block saving an engine without one; check uniqueness only when a non-empty serial is provided.
- Do not start long-running dev servers or Electron unless asked; verify with the build, lint, and test commands below.

## Validation

- Backend tests: from `backend`, run `venv\Scripts\python.exe -m unittest` when changing backend code.
- Frontend production/type check: from `frontend`, run `npm run build`.
- Parser regression tests: from `frontend`, run `npm run test:parsers`.
- Run `npm run lint` from `frontend` when changing frontend code.
