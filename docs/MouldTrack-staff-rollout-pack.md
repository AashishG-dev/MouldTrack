# MouldTrack — Staff Rollout Pack (Max Solid)

Use after your own 2-PC sync test passes. Fill the server address once
(from Settings on your server PC, e.g. `http://192.168.1.50:4310`), then
forward the message below. Give each person their PIN individually — do not
post the PIN list in a group chat.

**Server address (fill in):** `http://______________:4310`

---

## 1. WhatsApp message to forward to the team

> Team, from today our mould work will be tracked in **MouldTrack** software.
>
> 1. I will install it on your PC (or give you the setup file). If Windows
>    shows "Windows protected your PC", click **More info → Run anyway**.
> 2. First screen: choose **"Connect to Server PC (Factory LAN)"** and enter
>    the server address I give you.
> 3. Login with your name and PIN (I will give yours personally), then
>    change your PIN in the **Users** screen.
> 4. **Your daily work:** open your mould → your stage → **Start Stage** when
>    you begin → **Mark Done — Request Approval** when finished. Your manager
>    approves on his PC and you get a notification.
> 5. If you see **"Server not reachable"**, inform me — do not keep working
>    offline for long; your changes are queued and will sync when the server
>    PC is back.
>
> Do not share your PIN with anyone. If anything looks wrong, take a photo
> of the screen and send it to me.

## 2. Login cards — cut and give one per person

PINs below are the seeded starting PINs. On first login, each person should
change their own PIN in the **Users** screen ("change your own PIN" —
verified in the app). As Owner you can also reset anyone's PIN there.

| Person (write real name) | Login to select | PIN | Reports to |
|---|---|---|---|
| | Project Manager | 2001 | Owner |
| | Planning-1 | 3001 | Project Manager |
| | Planning-2 | 3002 | Project Manager |
| | Planning-3 | 3003 | Project Manager |
| | DesignMgr-1 | 4001 | Project Manager |
| | Designer-1 (2D) | 5001 | Designer Manager |
| | Designer-2 (2D) | 5002 | Designer Manager |
| | Designer-3 (3D) | 5003 | Designer Manager |
| | Designer-4 (3D) | 5004 | Designer Manager |
| | Programmer-1 (CAM) | 6001 | Planning-1 |
| | Programmer-2 (CAM) | 6002 | Planning-1 |
| | Programmer-3 (CAM) | 6003 | Planning-1 |
| | VMC-Op-1 | 7001 | Planning-1 |
| | VMC-Op-2 | 7002 | Planning-1 |
| | VMC-Op-3 | 7003 | Planning-1 |
| | VMC-Op-4 | 7004 | Planning-1 |
| | EDM-Op-1 | 8001 | Planning-1 |
| | EDM-Op-2 | 8002 | Planning-1 |
| | EDM-Op-3 | 8003 | Planning-1 |

**Four extra logins exist but are switched OFF** (they cannot log in until
you activate them): Fitting-1 / 9001 (reports to Planning-1), QC-1 / 9002
(Project Manager), Purchase-1 / 9003 (Planning-1), Dispatch-1 / 9004
(Project Manager). If your fitting / QC / purchase / dispatch people will
use MouldTrack, activate theirs first: Owner login → **Users & Hierarchy**
→ tick **Active** on that row → **Save** → rename to the real name → hand
over the card. Until then, those stages are approved by their manager.

Owner login stays with you only: **Owner-1 / 1001** — change this PIN first,
before rollout (Users screen).

## 3. Rollout order (one sitting, ~30 minutes)

1. Your server PC: install 1.0.6 → "This PC is the Server" → Owner-1/1001 →
   note the Settings server address → tick **Start MouldTrack automatically
   when Windows starts** and **Minimize to tray**. (Already set up from
   today's test? Skip the install — just tick those two boxes in Settings.)
   Then, before installing on staff PCs, do the 2-minute router fix from
   the test guide: reserve a fixed IP for the server PC ("DHCP
   reservation" / "static lease") so its address never changes after a
   router restart or power cut — otherwise every staff PC disconnects
   until the new address is entered on each one.
2. Change the Owner PIN (Users). Rename users to real names using the
   Day-1 sheet, and activate Fitting/QC/Purchase/Dispatch logins if those
   people are joining (§2).
3. Run the 2-PC sync test (Designer-1 marks M-2410 2D Design Done → you
   approve). Only after this passes: **Settings → Remove Sample Moulds —
   Start Clean**.
4. Create your first real moulds (Day-1 sheet §3) and set each one's current
   stage.
5. Install on staff PCs one by one, hand each person their login card, and
   watch them do one Start → Mark Done on a real mould.
6. End of day: **Settings → Export Backup** → save the zip to a pen drive or
   Google Drive. (The server also auto-backs-up daily, last 7, on the same
   PC — the pen-drive copy protects against disk failure.)

## 4. If something fails — what to send Muse

- Installer will not run → photo of the exact Windows message.
- Second PC cannot connect → first check two things on the server PC:
  (a) the address entered on the second PC is the one labelled **"Factory
  PCs connect to"** in Settings (not a Tailscale `100.x` or virtual-adapter
  address), and (b) Windows Firewall allows MouldTrack (Windows Settings →
  Privacy & security → Windows Security → Firewall → Allow an app → tick
  MouldTrack, Private + Public). After a router restart the LAN address can
  also change — the test guide explains the 2-minute router fix. Still
  stuck → photo of the error + the Settings address.
- Notification does not arrive → screenshot of the Designer PC after
  Mark Done, and of your bell/Approvals screen.
- Any screen looks wrong → screenshot of that screen; it gets fixed in the
  next build.

## 5. Rules that keep the data clean

- One server PC, always on during work hours, plugged in. Nobody else
  selects "This PC is the Server".
- Mark Done only when the stage work is actually finished — approval
  unlocks the next stage for the next person.
- Do not edit another person's stage. If your stage is blocked, create a
  task for your manager instead.
- Home access: only through Tailscale (test guide §6), never by opening
  router ports.
