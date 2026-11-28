# MANDI

**Modern Agri-Network for Digital Invoicing**

Voice-first bookkeeping for Indian fruit & flower wholesale vendors.

**Phase 1 (this build):** username → onboard → Wispr Flow dictation textbox → LLM parse → save to MongoDB → dashboard / ledger.

**Phase 2 (next):** natural-language Q&A chatbot over the same DB.

## Stack

- Next.js 16 (App Router) — FE + API
- MongoDB Atlas free tier
- Wispr Flow (desktop Caps Lock dictation) for speech-to-text into a textbox
- OpenAI `gpt-4o-mini` for sale/payment extraction
- Deploy target: Vercel Hobby

## Setup

1. Copy env file:

```bash
cp .env.local.example .env.local
```

2. Fill in:

- `MONGODB_URI` — Atlas connection string (DB name `mandi` is set in code)
- `OPENAI_API_KEY` — for LLM parse

3. In Atlas: allow your IP (or `0.0.0.0/0` for hackathon) and create a user.

4. Run:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

- Enter a **username** (no password)
- Or tap **Load demo data (@demo)** to seed sample sales

## Voice flow

1. Home → focus the textbox
2. Press **Caps Lock** (Wispr Flow) and speak Hinglish, e.g.  
   `Ramesh ko 5 peti kela, 400 rupaye peti ke hisaab se diya. Payment baad mein karega.`
3. Tap **Hisab nikaalo** (or Ctrl+Enter)
4. Confirm card → **Haan, save**
5. Dashboard / Ledger update

## API map

| Route | Purpose |
|-------|---------|
| `GET/POST /api/vendor` | Vendor profile by username |
| `POST /api/voice/parse` | Dictated text → structured sale/payment |
| `GET/POST /api/transactions` | Ledger CRUD |
| `GET /api/dashboard` | Today’s summary |
| `POST /api/seed` | Demo fruit/flower data |

## Notes

- Identity = `username` in `localStorage` (`mandi_username`)
- Browser TTS speaks confirmations (`hi-IN`)
- Without `OPENAI_API_KEY`, parse falls back to a simple Hinglish regex
- Speech-to-text is handled by Wispr Flow outside the app (no Whisper API)
