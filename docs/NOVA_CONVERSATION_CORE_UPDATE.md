# NOVA Conversation Core + Animated NOVA Core Update

This update builds on the supplied `NOVA_Auto_Language_Male_Voice_v2` project.

## Included changes

- Added per-user conversations stored in PostgreSQL/SQLite through `nova_conversations`.
- Added authenticated API operations to list, create, rename, and delete an individual conversation.
- Chat messages are now scoped to a conversation. The selected conversation ID is sent with every chat request, and history is fetched independently per conversation.
- Existing chat messages are preserved during startup migration and grouped into a `Previous chat` conversation per user.
- The UI now has a chat list, New Chat, Rename, and individual Delete actions. Deletion requires confirmation and removes the conversation's messages from the backend.
- The existing global clear-history endpoint remains available and now removes all conversations and their messages for the signed-in user.
- NOVA Core now has distinct Listening, Thinking/Processing, and Speaking animation states. Speaking pulses the center core, orbits, scan and expanding rings while the existing voice pipeline reports `speaking`.
- Existing Gemini chat, multilingual transcription, male Edge TTS, authentication, tasks, memory and other project files are retained.

## Database compatibility

On startup, the backend creates the new conversations table and performs an additive migration if `chat_messages.conversation_id` is missing. It then groups old messages into a `Previous chat` conversation rather than deleting them.

## Verification performed in the build environment

- Frontend TypeScript strict check: passed (`node node_modules/typescript/bin/tsc --noEmit`).
- Backend Python bytecode compilation: passed.
- SQLite startup schema/migration smoke test: passed.
- Windows desktop runtime, the user's PostgreSQL instance, Gemini API calls, microphone capture and Edge TTS playback were not executable in this build environment and still require testing on the target PC.

## Install

1. Close NOVA.
2. Rename the existing `C:\NOVA` folder to `C:\NOVA_BACKUP` (do not delete it).
3. Extract this archive into `C:\` so it creates `C:\NOVA`.
4. Run `C:\NOVA\START_NOVA.bat`.
5. Sign in and verify that existing chat history appears under `Previous chat`; create a new chat and test switching, renaming and deleting.

Keep the included `.env` private. Do not share the archive because it contains local configuration.
