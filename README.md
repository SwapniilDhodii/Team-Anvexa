# BriefRelief (BriefReady)

> A brief that shows its holes instead of hiding them.

**Live Project:** [https://team-anvexa.vercel.app/](https://team-anvexa.vercel.app/)

BriefReady reviews raw website project requests from clients, verifies every claimed requirement against exact quotes in the original text, flags unclear or contradictory wording, prioritizes Guess-Risk questions, handles client replies and follow-up message changes, and supports an AI Conversation workspace with safe unapplied proposals alongside Level 3 accounts and saved briefs.

## Key Features

- **Quote-verified evidence**: Every Confirmed or Unclear point ties back to an exact substring in the untouched client text; fabricated or non-matching quotes are downgraded or rejected (`I1–I10`).
- **Hybrid AI + deterministic rules**: When configured, the FastAPI + Google Gemini backend extracts candidate spans (`/api/extract`) and powers project chat (`/api/chat`), while the client-side rules engine assigns every label, Guess-Risk level, reply merge, and change finding.
- **Automatic rules-only fallback**: If `/api/extract` is unconfigured, timed out, or unavailable, BriefReady falls back cleanly to in-browser rules-only analysis.
- **Strict scope protection**: Unresolved items remain `To be confirmed` in the draft brief and never appear as deliverables checkboxes; accepted AI chat proposals remain Unclear under `AI suggestions you accepted`.
- **Full responsive workflow + Level 3 accounts**: Public Landing page with live example output, multi-tab workspace (`Overview`, `Confirmed`, `Unclear`, `Missing`, `Exclusions`, `Evidence`, `Requirement review`, `Brief`, `Deliverables`, `Questions`, `New client message`, `AI Conversation`, `Final review`, `Export`), manual `.json` Session File save/open in guest mode, and optional Sign In / Create Account / My Briefs / Profile backed by SQLite + Argon2id.

## Repository Structure

```text
.
├── backend/
│   ├── app/
│   │   ├── account_routes.py  # Level 3 auth, account deletion, projects, and saved messages endpoints
│   │   ├── account_schemas.py # Pydantic v2 schemas for auth, projects, and saved messages
│   │   ├── config.py          # Environment settings, DB path, cookie flags, and request byte limits
│   │   ├── db.py              # SQLite Database wrapper and versioned idempotent migrations
│   │   ├── errors.py          # Structured error definitions and handlers
│   │   ├── gemini_client.py   # Google GenAI SDK integration for extract and chat
│   │   ├── main.py            # FastAPI app, CORS (with credentials), request guards, safe logging
│   │   ├── prompts.py         # Bounded extraction and anti-injection chat prompts
│   │   ├── routes.py          # /api/health, /api/extract, and /api/chat endpoints + rate limiting
│   │   ├── schemas.py         # Pydantic request/response models for extract and chat
│   │   └── security.py        # Argon2id password hashing and constant-time cookie/CSRF helpers
│   ├── tests/                 # Pytest suite (fake Gemini client & isolated DB; zero live API calls)
│   ├── .env.example
│   ├── README-backend.md
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api/               # extractClient.ts, chatClient.ts, accountClient.ts
│   │   ├── data/              # Deterministic lexicons, cue lists, risk rules, question templates
│   │   ├── engine/            # Pure extractors, quote check, invariants (I1-I10), proposals, sessionFile, brief builders
│   │   ├── styles/            # Design tokens, base/layout/component/screen styles, and print.css
│   │   ├── ui/
│   │   │   ├── components/    # Accessible UI primitives (Button, Dialog, ItemCard, ProposalCard, SessionFileControl, Tabs, Table, etc.)
│   │   │   ├── screens/       # Landing Start, New, Progress, Overview, Findings, Evidence, Brief, Conversation, SignIn, CreateAccount, Dashboard, Profile, Privacy, Help, etc.
│   │   │   ├── shell/         # AppShell, collapsible Sidebar/drawer, and TopBar with real save status
│   │   │   ├── CopyButton.tsx
│   │   │   ├── HighlightedText.tsx
│   │   │   ├── PrivacyNote.tsx
│   │   │   └── RiskBadge.tsx
│   │   ├── App.tsx
│   │   ├── constants.ts
│   │   └── main.tsx
│   ├── tests/                 # Vitest engine, UI, invariant (S1-S3, I1-I10), and source-scan suites
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   ├── tsconfig.json
│   └── vite.config.ts
├── .gitignore
└── README.md
```

## Tech Stack

- **Frontend**: React 18, TypeScript (strict), Vite, Vitest
- **Backend**: Python, FastAPI, Pydantic v2, Google GenAI SDK (`google-genai`), Argon2id (`argon2-cffi`), SQLite (`sqlite3`), Uvicorn, httpx, Pytest

## Setup and Run Locally

### 1. Backend (FastAPI + Gemini + SQLite)

```bash
cd backend
cp .env.example .env
pip install -r requirements.txt
```

Edit `backend/.env` and set local values (never commit `backend/.env`):

```env
GEMINI_API_KEY=your-gemini-api-key-here
GEMINI_MODEL=your-gemini-model-name
ALLOWED_ORIGINS=http://localhost:5173
AI_TIMEOUT_SECONDS=20
RATE_LIMIT_PER_MINUTE=30
DATABASE_PATH=./data/briefready.sqlite3
SESSION_COOKIE_SECURE=false
SESSION_TTL_SECONDS=604800
AUTH_RATE_LIMIT_PER_MINUTE=10
```

Start the API server:

```bash
cd backend
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (React + Vite)

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173` in your browser. (`frontend/.env` defaults to `VITE_API_BASE_URL=http://127.0.0.1:8000`.)

## Testing and Build Verification

- **Frontend tests & production build**:
  ```bash
  cd frontend
  npm test
  npm run build
  ```
- **Backend tests** (uses fake Gemini responses and isolated SQLite; makes no live API calls):
  ```bash
  cd backend
  pytest -v
  ```

## Privacy and Security Notes

- In **guest mode**, pasted text and session state exist only in React memory (or optional user-downloaded `.json` session files); browser storage APIs are never used.
- When **signed in (Level 3)**, account identity (name, email, Argon2id hash), saved projects, and saved chat messages are stored in server SQLite (`DATABASE_PATH`) using an `HttpOnly`, `SameSite=Lax` cookie + CSRF header. Free ephemeral hosts without persistent storage may wipe SQLite files on restart `[TEAM TO CONFIRM]`.
- Server logs record only request IDs, method/path, status codes, timings, and error codes—never request bodies, passwords, session tokens, or API keys.
- `GEMINI_API_KEY` remains strictly on the backend and is never sent to or returned to the browser.
