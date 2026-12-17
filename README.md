# MTG Collection Home

A self-hosted Magic: The Gathering collection tracker that runs on your own machine. It is reachable **only** through your private [Tailscale](https://tailscale.com) network, from anywhere in the world.

- **Search** a card and see right away whether you own it, how many, and where it's stored.
- **Pick the exact printing** you own from every card art on Scryfall.
- **Store cards** in boxes, binders or decks, with quantity, foil and condition.
- **Browse and filter** your collection by color, type, rarity, set, artist, mana value, rules text and more.
- **Import decklists** pasted from Moxfield, Archidekt or ManaBox (`4 Lightning Bolt (2X2) 117 *F*`).
- **Track collection value** from Scryfall price data.

Card data and images come from the [Scryfall API](https://scryfall.com/docs/api), which is free and needs no API key. This project is not produced by or endorsed by Scryfall or Wizards of the Coast.

---

## How it works

```text
Your phone / laptop              Host machine (Docker)
+------------------+            +--------------------------------------------+
| Tailscale app    |  Tailscale | tailscale ---> frontend ---> backend       |
| + browser        | ---------> | (mtg-home)     Vite :5173   FastAPI+SQLite |
+------------------+            +--------------------------------------------+
```

| Service | Role | Exposed to |
|---|---|---|
| `tailscale` | Joins your tailnet as its own device (default name `mtg-home`) and serves the app over HTTPS | Your tailnet only |
| `frontend` | React + Vite + Tailwind UI. Passes `/api` requests on to the backend | Tailscale container, plus `127.0.0.1:5173` on the host |
| `backend` | FastAPI + SQLite + Scryfall client | Docker's internal network only |

The app is **not** published on your Wi-Fi or local network. If a device isn't on your tailnet, it can't reach the app.

> ⚠️ The app has **no login of its own**. Tailscale is the access control. Never expose these ports directly to the internet, and don't enable Tailscale Funnel for it.

---

## Setup

### Requirements

- A machine that stays on, running Docker and Docker Compose
- A free [Tailscale account](https://login.tailscale.com/start)

### 1. Enable HTTPS on your tailnet (one time)

In the [Tailscale admin console → DNS](https://login.tailscale.com/admin/dns), turn on **MagicDNS** and **HTTPS Certificates**.

### 2. Create an auth key

In [Admin console → Settings → Keys](https://login.tailscale.com/admin/settings/keys), click **Generate auth key**. Leave **Reusable** and **Ephemeral** off. The key is only used the first time the container logs in.

### 3. Configure

```bash
git clone <this-repo>
cd mtg_collection_home
cp .env.example .env
# edit .env → paste your key into TS_AUTHKEY, optionally change TS_HOSTNAME
```

### 4. Start

```bash
docker compose up -d --build
docker compose logs -f tailscale     # wait for it to log in
```

A new device named `mtg-home` appears in your Tailscale admin console.

### 5. Open it

From any device on your tailnet:

```text
https://mtg-home.<your-tailnet>.ts.net
```

Your tailnet name is shown in the [DNS page](https://login.tailscale.com/admin/dns). It looks like `tailXXXXXX.ts.net`. On the host machine itself, http://localhost:5173 also works.

### Recommended: disable key expiry

Tailscale devices must re-authenticate every 180 days by default. To avoid that, open the `mtg-home` device in [Machines](https://login.tailscale.com/admin/machines), click **⋯**, and choose **Disable key expiry**.

---

## Giving other people access

Everyone needs the **Tailscale app** installed and signed in with their own account. Install it from the App Store or Google Play, or from https://tailscale.com/download for Windows, macOS and Linux.

There are two ways to let someone in:

- **Share only the app (recommended):** in [Machines](https://login.tailscale.com/admin/machines), click **⋯** next to `mtg-home`, choose **Share…**, and send them the link. They can reach the app and nothing else on your network.
- **Invite them to your tailnet:** in [Users](https://login.tailscale.com/admin/users), click **Invite users**. They become a member and can see every device on your tailnet, so do this only for people you fully trust.

Anyone with access can add, edit and delete cards.

---

## Running without Docker

`start.sh` runs both servers directly. They listen on `127.0.0.1` only, so you put Tailscale in front of them yourself:

```bash
sudo apt install python3-venv nodejs npm   # Debian/Ubuntu
./start.sh
sudo tailscale serve --bg 5173            # serve over your machine's own Tailscale name
```

In this mode, the database is saved at `backend/mtg_collection.db`.

---

## Data & backups

With Docker, the database lives in the `mtg_db` volume. To back it up:

```bash
docker compose cp backend:/app/data/mtg_collection.db ./mtg_collection.backup.db
```

The SQLite database stores the full Scryfall data for every card you add, plus your own fields (quantity, foil, condition, location and notes). This lets the collection page filter by almost anything.

---

## Development

| Path | What |
|---|---|
| `backend/main.py` | FastAPI app. API docs at `/docs` (reach them from inside the container or through `start.sh`) |
| `backend/routers/` | `cards`, `decks`, `locations`, `scryfall`, `import` |
| `backend/services/` | Scryfall client and decklist importer |
| `frontend/src/pages/` | Search, card arts, add card, collection and decks pages |
| `tailscale/serve.json` | Tailscale serve config (HTTPS → Vite) |

The source folders are mounted into the containers, so edits hot-reload without a rebuild.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| `https://mtg-home...` refuses the connection | Turn on **HTTPS Certificates** in the [DNS settings](https://login.tailscale.com/admin/dns), then run `docker compose down && docker compose up -d` |
| Page shows **502** | The frontend lost its network, usually because the `tailscale` container was restarted on its own. Run `docker compose up -d --force-recreate frontend`. Restart the whole stack instead of the `tailscale` service alone |
| Page won't load on a device | Make sure the Tailscale app is **Connected** on that device |
| Card searches fail | The host needs internet access to reach `api.scryfall.com` |

---

## Security notes

- `.env` (auth key) and `tailscale/state/` (the device's private key) are **gitignored**. Never commit them.
- No ports are published on the LAN. The only host port is `127.0.0.1:5173`.
- The backend only talks to `api.scryfall.com`.
