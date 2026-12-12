# MouldTrack Cloud Deploy Guide — Max Solid

**Chosen host: Oracle Always Free VM (₹0, always-on).** This guide makes the Oracle
path the primary route, step by step. Render and generic VPS are shorter alternatives
at the end.

You need: the `MouldTrack-cloud-server.zip` package, a domain name for HTTPS
(e.g. `mouldtrack.maxsolid.in` — any domain you control; a subdomain works),
and ~30 minutes.

> **Account creation is your step.** Oracle requires an account in your/company's name
> with card verification. Always Free resources are **not charged** — the card is only
> for identity verification, and Oracle warns before anything billable. Everything
> after VM creation below is copy-paste.

---

## Part A — Oracle Always Free VM (primary route)

### A1. Create the Oracle account and VM (your clicks)

1. Go to **oracle.com/cloud/free** → **Start for free** → create the account
   (company name, email, card verification).
2. In the Oracle Console: **Compute → Instances → Create Instance**.
3. Settings:
   - Name: `mouldtrack-server`
   - Image: **Ubuntu 22.04** (Canonical)
   - Shape: **VM.Standard.A1.Flex** (Ampere, Always Free) — 2 OCPU / 12 GB is plenty
     (free tier allows up to 4 OCPU / 24 GB total)
   - Add your SSH public key (or let Oracle generate a key pair and **download the private key**)
4. Create. Note the instance's **Public IP address**.
5. **Networking → Virtual Cloud Network → Security Lists → Default Security List →
   Add Ingress Rules** (this is the cloud firewall — without it, nothing connects):
   - Source `0.0.0.0/0`, TCP, Destination Port **80** (HTTP, for HTTPS certificate)
   - Source `0.0.0.0/0`, TCP, Destination Port **443** (HTTPS)
   - (Port 22 SSH is already open by default. Do **not** open 4310 publicly —
     Caddy will proxy to it locally.)

### A2. Connect and install Node.js

From your PC's terminal (or use Oracle's Cloud Shell):

```bash
ssh -i /path/to/your-key.key ubuntu@<VM-PUBLIC-IP>

sudo apt-get update
sudo apt-get install -y nodejs npm unzip
node -v   # should print v18+ or v20+
```

### A3. Upload and unpack the server package

From your PC (new terminal window):

```bash
scp -i /path/to/your-key.key MouldTrack-cloud-server.zip ubuntu@<VM-PUBLIC-IP>:/home/ubuntu/
```

Back on the VM:

```bash
sudo mkdir -p /opt/mouldtrack/data
sudo chown -R ubuntu:ubuntu /opt/mouldtrack
cd /opt/mouldtrack
unzip /home/ubuntu/MouldTrack-cloud-server.zip
ls   # server.js  server-store.js  data.js  package.json  Dockerfile  Caddyfile  mouldtrack.service ...
```

### A4. Run it as a service (auto-start, auto-restart)

```bash
sudo cp mouldtrack.service /etc/systemd/system/mouldtrack.service
sudo systemctl daemon-reload
sudo systemctl enable mouldtrack
sudo systemctl start mouldtrack
sudo systemctl status mouldtrack   # should say "active (running)"
curl http://localhost:4310/api/health
# → {"ok":true,"name":"MouldTrack Server",...}
```

The service file already sets `PORT=4310` and `DATA_DIR=/opt/mouldtrack/data`.
To set your own session secret, edit the service file and uncomment `SESSION_SECRET`.

### A5. HTTPS with Caddy (free Let's Encrypt certificate)

1. Point your domain's DNS **A record** to the VM public IP
   (e.g. `mouldtrack.maxsolid.in → <VM-PUBLIC-IP>`). Wait a few minutes for DNS.
2. Install Caddy:

```bash
sudo apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt-get update && sudo apt-get install -y caddy
```

3. Configure:

```bash
sudo cp /opt/mouldtrack/Caddyfile /etc/caddy/Caddyfile
sudo nano /etc/caddy/Caddyfile   # replace mouldtrack.maxsolid.example with your real domain
sudo systemctl restart caddy
```

4. Test from your PC browser: open `https://mouldtrack.maxsolid.in/api/health`
   → you should see `{"ok":true,...}` with a valid padlock.

### A6. Point the Windows EXE at the cloud server

On **every** PC (factory and home):

1. Open MouldTrack → **Settings**.
2. Server URL: `https://mouldtrack.maxsolid.in` → **Save & Reconnect**.
3. Login with your usual user + PIN.

Works identically from factory and home — no LAN or tunnel needed anymore.

### A7. Bring your existing data across (from the PC server)

1. On the old PC server: Owner login → **Settings → Export Backup** → save the zip.
2. On any PC connected to the cloud server: Owner login → **Settings → Import Backup**
   → choose that zip. Moulds, users, PINs, tasks, and uploaded files all come across.
3. Switch the old PC's Server Mode OFF.

### A8. Backups on Oracle

- **App backup (easiest):** Owner → Settings → Export Backup, weekly. Store the zip
  somewhere safe (Google Drive / pen drive).
- **Server backup:** copy the data folder:
  ```bash
  tar -czf mouldtrack-backup-$(date +%F).tar.gz -C /opt/mouldtrack data
  ```
- Oracle also offers boot-volume backups in the console (Block Storage → Backups).

### A9. Security checklist

- [ ] Change every default PIN (Users screen) — the seed PINs are public in the test guide.
- [ ] HTTPS only: clients use `https://…`; port 4310 stays closed in the Security List.
- [ ] SSH: keep the private key safe; never share it.
- [ ] Ubuntu updates: `sudo apt-get update && sudo apt-get upgrade` monthly.
- [ ] The login screen lists user names for selection; PINs are hashed server-side and
      all data APIs require a login token. For a small company team this is appropriate;
      do not share the server URL publicly.

---

## Part B — Render (alternative, has a free-tier warning)

`render.yaml` is included in the server package.

1. Push the server package contents to a GitHub repo.
2. Render Dashboard → **New → Blueprint** → select the repo → Apply.
3. Render builds the Docker image and gives you `https://mouldtrack-maxsolid.onrender.com`.
4. Set that URL in the EXE Settings.

**Warnings:** Render's free tier **sleeps after ~15 minutes idle** (first login after
sleep takes ~30–60 seconds) and free instances have **no persistent disk** — data can
reset on redeploy. Use Render only for a trial; Oracle Always Free (Part A) is the
recommended production home. A paid Render instance with a persistent disk removes
both limits.

## Part C — Generic VPS (alternative)

Any small VPS (Hetzner, DigitalOcean, Linode, Contabo — roughly ₹400–600/month for
1–2 GB RAM) works with the exact same steps as Part A2–A5: Ubuntu, Node, systemd
service, Caddy HTTPS, open ports 80/443 in the provider firewall. Docker alternative:

```bash
docker build -t mouldtrack .
docker run -d --restart unless-stopped -p 4310:4310 -v mouldtrack-data:/data mouldtrack
```

then put Caddy in front the same way.

---

## Costs at a glance

| Option | Cost | Always-on | Notes |
|---|---|---|---|
| Oracle Always Free VM | ₹0 | Yes | Recommended. Card verification only; Always Free shapes uncharged. |
| Render free | ₹0 | No (sleeps) | Trial only; no persistent disk on free tier. |
| Small VPS | ~₹400–600/mo | Yes | Simplest signup; same setup steps. |
| Domain | ~₹800–1,200/yr | — | Needed for HTTPS on Oracle/VPS. Render gives a free subdomain. |

## Troubleshooting

- **EXE says "Server not reachable":** check the URL (https, no trailing path), open
  `https://your-domain/api/health` in a browser, check `systemctl status mouldtrack`
  and `systemctl status caddy` on the VM, and confirm Security List ports 80/443.
- **Certificate error:** DNS A record must point to the VM and ports 80/443 must be
  open before Caddy can issue the certificate. Wait 5 minutes after DNS changes.
- **Login fails after import:** imported PINs come from the backup; use the PINs that
  were active when the backup was exported.
- **Server logs:** `journalctl -u mouldtrack -f`
