# BriefRelief

> A brief that shows its holes instead of hiding them.

BriefRelief reviews raw website project requests from clients, verifies every claimed requirement against exact quotes in the original text, flags unclear or contradictory wording, and produces an editable draft brief, deliverables checklist, and prioritized client clarification questions.

## Key Features

- **Quote-verified evidence**: Every Confirmed or Unclear point ties back to an exact substring in the untouched client request; fabricated or non-matching quotes are downgraded or rejected.
- **Hybrid AI + deterministic rules**: When configured, the FastAPI + Google Gemini backend extracts candidate spans while the client-side rules engine performs contradiction checks, caution flags, missing-decision detection, and final `Confirmed` / `Unclear` / `Missing` labelling.
- **Automatic rules-only fallback**: If the backend or Gemini API is unavailable, timed out, or unconfigured, BriefRelief falls back cleanly to in-browser rules-only analysis.
- **Strict scope protection**: Unresolved items remain `To be confirmed` in the draft brief and never appear as deliverables checkboxes.
- **Single-screen tabbed workbench**: Interactive side-by-side source highlighting synced with `Review`, `Draft brief`, `Checklist`, and `Questions` tabs plus one-click plain-text copy controls.

## Repository Structure

```text
.
├── backend/
│   ├── app/
│   │   ├── config.py          # Environment settings and limits
│   │   ├── errors.py          # Structured error definitions and handlers
│   │   ├── gemini_client.py   # Google GenAI SDK integration with schema validation
│   │   ├── main.py            # FastAPI app, CORS, request-size and logging middleware
│   │   ├── prompts.py         # System instruction and bounded user prompt builder
│   │   ├── routes.py          # /api/health and /api/extract endpoints + rate limiting
│   │   └── schemas.py         # Pydantic request/response models
│   ├── tests/                 # Pytest suite (fake Gemini client; zero live API calls)
│   ├── .env.example
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api/               # extractClient.ts backend fetch and failure mapping
│   │   ├── data/              # Deterministic lexicons, cue lists, question templates
│   │   ├── engine/            # Extractors, quote check, labelling, brief/checklist/question builders
│   │   ├── ui/                # Accessible React workbench components
│   │   ├── App.tsx
│   │   ├── constants.ts
│   │   ├── main.tsx
│   │   └── styles.css
│   ├── tests/                 # Vitest engine, invariant (S1-S3, I1-I6), and source-scan suites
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
- **Backend**: Python, FastAPI, Pydantic v2, Google GenAI SDK (`google-genai`), Uvicorn, httpx, Pytest

## Setup and Run Locally

### 1. Backend (FastAPI + Gemini)

```bash
cd backend
cp .env.example .env
pip install -r requirements.txt
```

Edit `backend/.env` and set your local values (never commit `backend/.env`):

```env
GEMINI_API_KEY=your-gemini-api-key-here
GEMINI_MODEL=gemini-3.8-flash
ALLOWED_ORIGINS=http://localhost:5173
AI_TIMEOUT_SECONDS=20
RATE_LIMIT_PER_MINUTE=30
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
- **Backend tests** (uses fake Gemini responses; makes no live network or API calls):
  ```bash
  cd backend
  pytest -v
  ```

## Privacy and Security Notes

- Client request text is not persisted on disk, in databases, cookies, or browser storage.
- Server logs record only request IDs, method/path, status codes, timings, and error codes—never request bodies or API keys.
- `GEMINI_API_KEY` remains strictly on the backend and is never sent to or returned to the browser.
