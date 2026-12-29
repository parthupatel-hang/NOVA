# NOVA — Your Personal AI System

A standalone desktop-ready React/TypeScript interface for NOVA.

## Run locally

Requirements:
- Node.js 20+
- npm

Install dependencies:

```bash
npm install
```

Start the development UI:

```bash
npm run dev
```

Open the local URL shown by Vite (normally `http://127.0.0.1:5173`).

## Build

```bash
npm run build
npm run preview
```

## Configuration

Copy `.env.example` to `.env` and set `VITE_NOVA_API_URL` if the backend is not at `http://127.0.0.1:8000`.

## Current scope

Sign-up, login, chat, tasks and voice talk to the NOVA FastAPI backend, so run it first. Some screens are still UI-only or stored in the browser. See [the feature status](../docs/FEATURE_STATUS.md).
