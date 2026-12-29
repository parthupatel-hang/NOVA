# NOVA Feature Status

This file distinguishes implemented backend behavior from UI-only or future capabilities. A visible UI control is not proof that a server-side feature is implemented.

| Feature | Current status | Notes |
|---|---|---|
| Futuristic NOVA interface | Existing UI preserved | React + TypeScript + Vite |
| Registration and OTP verification | Backend foundation implemented | Development OTP is printed in backend terminal; no email/SMS delivery |
| Password login | Backend implemented | Argon2 password hashing |
| Access/refresh tokens | Backend implemented | JWT access token and rotating refresh token |
| User identity isolation | Implemented for auth, tasks, chat and memories | Queries are scoped to authenticated user ID |
| Tasks | Backend CRUD implemented | Persistent PostgreSQL records |
| Gemini chat | Implemented | Requires `NOVA_GEMINI_API_KEY`; key remains on backend |
| Chat history | Implemented | Persistent and user-scoped |
| Personal memories | Basic implementation | Explicit user-created text memories; no semantic/vector retrieval yet |
| Human-like interaction profile | Implemented foundation | Per-user conversation style, warmth, humor, answer detail, proactivity, language and form-of-address preferences; tone cues are heuristic only |
| Audit events | Basic implementation | Chat and memory events; not a complete security audit subsystem |
| Profile/avatar | UI/local browser storage | Cross-device profile persistence pending |
| Calendar | UI/local browser storage | Backend persistence pending |
| Devices | UI/local browser storage | Trusted-device enrollment/revocation pending |
| Files | UI | Secure file storage and resource permissions pending |
| Knowledge/RAG | UI | Document ingestion, embeddings and retrieval pending |
| Biometric/passkeys | Capability detection/UI only | WebAuthn registration and authentication pending |
| Google SSO | UI placeholder | OAuth/OIDC backend integration pending |
| Password reset | UI placeholder | Secure reset token and email delivery pending |
| Voice | Implemented in source | Gemini Live with browser voice fallback; needs testing with a real API key and microphone |
| Speech output | Implemented in source | Gemini Live audio; `edge-tts` or browser speech as fallback |
| Speaker recognition | Not implemented | Explicit enrollment and step-up authentication required |
| Zero-Trust action engine | Not implemented | Desktop tools run without a separate approval prompt |
| Autonomous agent | Not implemented | Planner/tool sandbox/approval/verification pending |
| Windows desktop agent | Partial | Open/close apps, type text, browser, screen, workspace listing. Android not implemented |
| Cross-device continuity | Not implemented | Requires authenticated device sync and policy enforcement |

## Security boundary

Gemini is a reasoning provider, not an authorization authority. No arbitrary shell execution is exposed. Chat and Live voice can, however, use desktop tools that open and close apps and type text. Critical actions must not be added until identity, risk analysis, permission checks, confirmation, execution sandboxing, verification and audit logging are implemented.
