# NOVA Update — Automatic Language + Male Voice

This update is based on the existing NOVA_Human_Intelligence_v1 project. Existing authentication, Gemini chat, PostgreSQL setup, tasks, memory, and UI files are retained.

## Included changes

- Removed the manual language selector from the chat composer and Home composer.
- Added a Delete Chat History control with a confirmation prompt; deletion is applied to the authenticated user's saved chat history in the backend.
- Removed the Language category and manual response-language preference from Settings.
- Removed the preferred-language control from Personality & Behaviour. The legacy database column is retained for compatibility, but the app no longer uses it to force a language.
- Text responses are instructed to mirror the language and code-switching in each message.
- Voice input now records only after the user presses the microphone button. It detects speech pauses locally, then sends that completed WAV segment to Gemini for multilingual transcription. The audio segment is not written to NOVA's database or saved by this feature.
- NOVA selects a male voice automatically from the generated response language:
  - English: `en-IN-PrabhatNeural`
  - Hindi: `hi-IN-MadhurNeural`
  - Gujarati: `gu-IN-NiranjanNeural`
- Male voice audio is generated through the `edge-tts` package and Microsoft's online Edge TTS service. Internet access is required. If that service is unavailable, the browser speech engine is used as a fallback; the fallback voice depends on voices installed in Windows/browser.

## Install on Windows

1. Close both NOVA terminal windows and close the NOVA browser tab.
2. Keep a backup of the current `C:\NOVA` folder.
3. Replace `C:\NOVA` with this package's `NOVA` folder.
4. Open `C:\NOVA\backend\SETUP_BACKEND.bat` and let it install the updated backend requirements, including `edge-tts`.
5. Run `C:\NOVA\START_NOVA.bat`.
6. In NOVA, sign in and press the microphone button. Allow microphone access if Windows/browser asks.

## Important data-flow note

When the microphone is explicitly enabled, each completed speech segment is sent to the configured Gemini API for transcription. The resulting NOVA reply text is sent to Microsoft's online Edge TTS service to generate speech. This voice feature requires internet access. It does not continuously upload microphone audio while the microphone control is off, and it does not save the recorded segment in NOVA's database.

## Validation performed in the build environment

- TypeScript check: passed (`tsc --noEmit`).
- Python syntax compilation: passed (`python -m compileall -q app`).
- Gujarati/Hindi/English and romanized-language detection samples: passed.
- Full Vite production build could not be run in the Linux build container because this archive contains Windows-specific Rolldown native dependencies. Run the normal build/startup on the target Windows PC to validate its native dependency set.
- Real microphone, Gemini API, Edge TTS network, and Windows playback tests still need to be performed on the target PC.
