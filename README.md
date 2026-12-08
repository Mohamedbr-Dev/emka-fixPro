# Emka FixPro

Maintenance management for a factory: machines, breakdowns, maintenance tasks,
spare-parts stock and reports — on the web and on the phone, in French, English and Arabic.

Built as my final-year project (PFE) during a full-stack internship at Emka Med,
January – June 2025.

**Live demo:** https://emka-fixpro.vercel.app — demo accounts open without a password;
the demo data is reset every night.

![Emka FixPro home page](docs/home.png)

## What it does

| Role | What they do |
|------|--------------|
| Operator | Reports a breakdown on a machine (text and photos) and gets a first AI analysis |
| Technician | Receives assignments, follows the AI diagnosis, requests spare parts, writes the report |
| Storekeeper | Manages the parts stock and answers part requests |
| Manager | Assigns work, follows problems to resolution, reads the dashboard (MTBF / MTTR per machine) |
| Admin | Manages users, roles and machines |

Notifications arrive live over WebSocket, and optionally by e-mail and SMS.

## Architecture

```mermaid
flowchart LR
    W[Next.js web app] --> N[nginx]
    M[Expo mobile app] --> N
    N --> D[Django REST API<br/>+ WebSocket]
    D --> P[(PostgreSQL)]
    D --> R[(Redis)]
    R --> C[Celery worker]
    C --> A[FastAPI analysis service]
    A --> L[Hosted LLM<br/>Ollama as fallback]
```

| Part | Technology |
|------|------------|
| API | Django 5, Django REST Framework, Channels (WebSocket), Celery + Redis |
| AI analysis | FastAPI service; a hosted model (OpenAI-compatible API) with a local Ollama model as fallback; one answer for the operator, one for the technician |
| Web | Next.js, TypeScript, i18next (fr / en / ar, right-to-left for Arabic) |
| Mobile | React Native (Expo), same API |
| Database | PostgreSQL |
| Deployment | Docker Compose locally; Render (API) + Vercel (web) + Neon (database) for the demo |

## Security

- Role permissions on every endpoint; cookie sessions with CSRF protection.
- The WebSocket is authenticated.
- Per-visitor rate limits, HSTS, and an internal-only AI service.
- Security tests live next to each module (`test_security.py`).

## Run it locally

Requirements: Docker Desktop.

```bash
cp .env.example .env      # then fill in the secrets
docker compose up -d --build
```

The app is served on http://localhost. Without `LLM_API_KEY` the analysis uses
Ollama on the host (`OLLAMA_URL`).

## Tests

```bash
cd backend && python manage.py test --settings=backend.test_settings   # 300+ API tests
cd backend/models && python -m unittest test_service                    # AI service
cd frontend_mobile/EmkaFixPro && npm test                               # mobile
```

CI runs all of them, plus type checks and the web build, on every push
(`.github/workflows/ci.yml`).

## Repository

```
backend/          Django API: users, machines, stock, rap_pro (problems, reports, dashboard),
                  notifications, websocket; models/ is the FastAPI analysis service
frontend-web/     Next.js web app
frontend_mobile/  Expo mobile app
nginx/, deploy/   reverse proxy and the single-container Render image
```

This public repository starts from a clean snapshot of the project; the earlier
development history is kept private.
