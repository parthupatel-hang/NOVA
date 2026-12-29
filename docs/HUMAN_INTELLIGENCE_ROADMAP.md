# NOVA Human-Like Intelligence Roadmap

NOVA is designed to provide a natural, adaptive and socially aware interaction experience while remaining transparent that it is an AI system. Human-like behaviour is a product of several bounded modules, not a claim of consciousness or genuine emotion.

## Implemented in this update — Human Interaction Core v1

- Per-user conversation persona persisted in PostgreSQL.
- Configurable style: balanced, friendly, professional or companion-like.
- Configurable warmth and humor levels.
- Adaptive, concise or detailed response preferences.
- Low, balanced or high proactivity preference.
- Automatic language mirroring or fixed English, Gujarati or Hindi preference.
- Optional form of address.
- Lightweight language-script and conversational-tone cues.
- Tone cues are explicitly uncertain and never treated as psychological assessments.
- Personality preferences do not grant security permissions or override authorization.
- Settings UI under Settings → Personality & Behaviour.

## Remaining human-like intelligence modules

1. **Conversation Engine v2** — interruption handling, turn-taking, references across longer conversations, clarification strategy and response timing.
2. **Memory Intelligence** — explicit and candidate memories, user approval, provenance, confidence, expiry, contradiction handling and semantic retrieval.
3. **Personal Knowledge / RAG** — document ingestion, chunking, embeddings, retrieval, citations and per-user isolation.
4. **Emotional-context modelling** — conservative conversational cues, uncertainty tracking, supportive response policies and safeguards against overclaiming.
5. **Voice Intelligence** — reliable Windows STT/TTS, barge-in, wake word, local processing options and voice settings; speaker recognition must not be the sole authentication factor.
6. **Reasoning and Goal Agent** — task decomposition, plans, tool schemas, action previews, approval gates, execution sandbox, verification and recovery.
7. **Zero-Trust Security Engine** — identity, RBAC/ABAC, device trust, resource scopes, step-up authentication, audit and emergency lockdown.
8. **Vision and Context Fusion** — opt-in screen/image understanding with explicit capture permissions and data boundaries.
9. **Proactive Intelligence** — user-approved triggers, schedules, context relevance, quiet hours and explainable suggestions.
10. **Integration and hardening** — migrations, automated tests, backup/recovery, performance, observability and Windows packaging.

## Non-negotiable boundaries

- No claim that NOVA is conscious, sentient or genuinely emotional.
- No autonomous privileged action without authorization and required confirmation.
- Gemini is a reasoning provider, never the security authority.
- Each account's data remains isolated; sharing requires explicit authorization.
- Mobile integration is out of the current scope.
- The Life Graph feature is excluded.
