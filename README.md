# MANDI

**Modern Agri-Network for Digital Invoicing**

Voice-first bookkeeping for Indian fruit, flower, and dairy wholesale vendors. Speak a sale, payment, stock update, or question — MANDI parses it, asks you to confirm, and saves it.

---

## 1. Install

### Prerequisites

| Requirement | Notes |
|-------------|--------|
| **Docker Desktop** (or Docker Engine + Compose) | Easiest way to run app + MongoDB |
| **OpenAI API key** | For parsing speech into sales / answers |
| **Wispr Flow** | Speech-to-text (outside the browser). Install on **Windows PC**, **Mac**, or **mobile** — [wisprflow.ai](https://wisprflow.ai) / your store listing |

> MANDI does **not** record audio itself. Wispr Flow turns your speech into text in the page textbox. Without Wispr Flow installed and working on your device, voice entry will not work.

### Option A — Docker Compose (recommended)

Starts **MANDI** on port `3000` and a local **MongoDB** on port `27017`.

```bash
# 1. Copy env and set your OpenAI key
cp .env.example .env
# Edit .env → OPENAI_API_KEY=sk-...

# 2. Build and start (app + mongo)
docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000).

Useful commands:

```bash
# Run in the background
docker compose up --build -d

# Stop
docker compose down

# Stop and wipe Mongo data volume
docker compose down -v

# View app logs
docker compose logs -f app
```

Compose sets `MONGODB_URI=mongodb://mongo:27017/mandi` for the app automatically. You only need `OPENAI_API_KEY` in `.env`.

### Option B — Local Node (no Docker)

Needs **Node.js 20+** and MongoDB Atlas (or your own Mongo).

```bash
npm install
cp .env.local.example .env.local
```

Edit `.env.local`:

```env
MONGODB_URI=mongodb+srv://USER:PASSWORD@cluster.mongodb.net/mandi?retryWrites=true&w=majority
OPENAI_API_KEY=sk-...
```

In Atlas: allow your IP (or `0.0.0.0/0` for a hackathon) and create a DB user.

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### First visit

1. Enter a **username** (no password)
2. Complete onboard (language, business, commodities)
3. Or tap **Load demo data (@demo)** to try with sample sales

---

## 2. How to use (voice)

### Before you speak

1. Install and sign in to **Wispr Flow** on the same PC, Mac, or phone you use for MANDI.
2. Open MANDI → go to the **Speak** tab.
3. Click once inside the **textbox** so it is focused (Wispr Flow types into the focused field).

### Mic + Wispr Flow flow

1. **Click the microphone button** in MANDI to start listening mode.
2. **Activate Wispr Flow** the way your device is set up — usually **hold Caps Lock** (Windows / Mac), or your Wispr Flow shortcut / on-screen control on mobile.
3. **Speak** your sale, payment, stock change, or question.
4. When you finish talking, **release** Caps Lock / stop Wispr Flow so the text appears in the box.
5. **Click the microphone button again** to stop listening and process.
6. Review the confirm card → **Save** to update records (or cancel / edit if something is wrong).

Tips:

- You can also press **Ctrl+Enter** after the text is in the box to process without the mic toggle.
- Speak Hindi, Marathi, Hinglish, English, or a mix — including romanized speech (e.g. `prathameshalaa`, `paac kg`).
- Confirmations can be read aloud by the browser (TTS).

---

## 3. What you can do

### Record a sale (payment pending or paid)

Say who bought what, quantity, rate, and whether they paid.

| Example | Meaning |
|---------|---------|
| `Ramesh ko 5 peti kela, 400 rupaye peti ke hisaab se diya. Payment baad mein karega.` | Sale to Ramesh — 5 crates banana @ ₹400, **payment not done** (pending) |
| `Suresh ko 10 kg apple diya, 50 rupaye kilo, usne cash de diya.` | Sale to Suresh — paid in full |
| `paac kg Apple prathameshalaa pannaas rupaye prati kilocyaa hishobaane vikale.` | Marathi: 5 kg apple to Prathamesh @ ₹50/kg, pending |
| `Ganesh ko 2 peti seb, Nandan ko 3 peti kela, dono pending.` | **Two buyers** in one utterance — two separate sales |

### Mark / record payment

| Example | Meaning |
|---------|---------|
| `Ramesh ne 2000 rupaye de diya.` | Payment received from Ramesh |
| `Suresh ka payment aa gaya, poora clear.` | Clear / reduce outstanding for Suresh |

### Update inventory (stock in)

| Example | Meaning |
|---------|---------|
| `Inventory mein 50 kg apple add karo.` | Restock +50 kg apple |
| `Stock badhao — 20 peti kela.` | Add 20 crates banana to stock |
| `Aaj 100 liter doodh aaya.` | Restock milk |

### Ask questions (no save — answers + charts)

| Example | Meaning |
|---------|---------|
| `Aaj ka hisab kya hai?` / `What is today’s summary?` | Today’s sales, cash in, pending |
| `Kitna pending hai?` | Outstanding payments |
| `Apple ka stock kitna bacha?` | Inventory left for apple |
| `Ramesh ka kitna baaki hai?` | One buyer’s outstanding |

### Tabs in the app

| Tab | Use |
|-----|-----|
| **Speak** | Dictate sales, payments, stock, or questions |
| **Today** | Dashboard — sales, collected, pending |
| **Stock** | Inventory quantities |
| **Ledger** | Transaction history / search |

---

## Stack (for developers)

- Next.js 16 (App Router) — frontend + API (`output: "standalone"` for Docker)
- MongoDB — vendors, buyers, transactions, inventory (Compose service `mongo`, or Atlas)
- Wispr Flow — speech → text into the textbox
- OpenAI `gpt-4o-mini` — parse + ask
- Docker Compose — `Dockerfile` + `docker-compose.yml`
- Deploy target: Vercel or any Docker host

### API map

| Route | Purpose |
|-------|---------|
| `GET/POST /api/vendor` | Vendor profile by username |
| `POST /api/voice/handle` | Dictate → parse sale/ask → structured result |
| `POST /api/voice/parse` | Dictated text → structured sale/payment |
| `GET/POST /api/transactions` | Ledger |
| `GET /api/dashboard` | Today’s summary |
| `POST /api/seed` | Demo data |

### Notes

- Identity = `username` in `localStorage` (`mandi_username`)
- Without `OPENAI_API_KEY`, parse falls back to a limited offline parser
- Speech-to-text is **only** via Wispr Flow (no Whisper API inside MANDI)
