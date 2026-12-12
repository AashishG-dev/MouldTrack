# MouldTrack Server — Max Solid

Standalone central server for the MouldTrack Windows app. No npm dependencies; needs Node.js 18+.

## Run

```bash
node server.js
# env: PORT (default 4310), DATA_DIR (default ./data), SESSION_SECRET (auto-created in DATA_DIR if unset)
```

Health check: `GET /api/health`

## Data

- `DATA_DIR/mouldtrack-db.json` — the database (atomic writes)
- `DATA_DIR/uploads/` — uploaded files (drawings, photos)
- `DATA_DIR/session-secret.txt` — login-token secret (keep private)

**Backup = copy the whole DATA_DIR folder**, or use Export Backup in the app (Owner login).

## Deploy

- Oracle Always Free VM (recommended): see `MouldTrack-cloud-deploy-guide.md`
- Docker: `docker build -t mouldtrack . && docker run -d -p 4310:4310 -v mouldtrack-data:/data mouldtrack`
- Render: `render.yaml` is included (free tier sleeps when idle — see guide)

## Security notes

- Put HTTPS in front (Caddy reverse proxy, see `Caddyfile`) before internet use.
- All API calls except health/login-user-list require a login token; permissions are enforced server-side.
- Change all default PINs after first login (Users screen).
