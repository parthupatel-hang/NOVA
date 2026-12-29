# NOVA Voice Engine (Browser Voice Mode)

> **Historical note:** this describes the earlier browser voice mode. Gemini Live voice was added later; see [NOVA_MARK_LVIII_INTEGRATION.md](NOVA_MARK_LVIII_INTEGRATION.md).

This update adds a browser-based, continuous turn-taking voice conversation to the existing NOVA application. Existing authentication, Gemini chat, chat history, personal memory, tasks, database models, and backend APIs are left unchanged.

## What is included

- Microphone speech recognition through the browser Web Speech API.
- Spoken NOVA replies through the browser Speech Synthesis API.
- Language selector: English (India), Hindi (India), and Gujarati (India).
- Continuous turn-taking: NOVA listens, sends the recognized transcript through the existing authenticated NOVA chat API, speaks the reply, and listens again.
- Stop/start control using the existing microphone buttons.
- Microphone permission and unsupported-browser error messages.
- Voice mode is stopped when the application enters Security Lockdown or the component is closed.

## Requirements

- Windows 10/11.
- Latest Google Chrome or Microsoft Edge.
- Microphone and speakers/headset.
- Existing NOVA backend configuration and Gemini API key.
- Browser microphone permission allowed for `http://127.0.0.1:5173`.

The browser Speech Recognition implementation may use the browser/vendor's online speech service. This is not offline speech recognition. Speech output uses voices available to the browser/operating system. Gujarati and Hindi voice quality/availability depends on installed browser/system voices.

## Start NOVA

1. Close any older NOVA windows before starting this copy (only one app should use ports 8000 and 5173 at a time).
2. Run `START_NOVA.bat` from the NOVA folder.
3. Sign in using your existing NOVA account.
4. Open NOVA in the latest Chrome or Edge browser.
5. In the Home voice bar, choose `EN`, `HI`, or `GU`.
6. Press the microphone button and allow microphone access.
7. Speak after the status changes to Listening. NOVA will send the transcript to the existing Gemini chat endpoint, speak its response, and return to listening.
8. Press the microphone button again to stop voice mode.

## Language selection

- `EN` uses `en-IN` speech recognition and speech output.
- `HI` uses `hi-IN` speech recognition and speech output.
- `GU` uses `gu-IN` speech recognition and speech output.

Choose the language that matches the language you are speaking. This version does not perform automatic language detection or automatic language switching within a single utterance.

## Troubleshooting

- **Microphone blocked:** Click the site controls beside the browser address bar, set Microphone to Allow, then reload NOVA.
- **Speech recognition unavailable:** Use the latest Chrome or Edge. Browser support and speech-service availability can vary by version and region.
- **No spoken reply:** Check Windows output device and volume. Check whether the selected language has an available speech voice in the operating system/browser.
- **No Gujarati/Hindi voice:** Text replies still appear in NOVA chat; install/enable a suitable Gujarati/Hindi speech voice in Windows if available.
- **NOVA does not answer:** Confirm the backend is running at `http://127.0.0.1:8000`, sign in again if needed, and verify the Gemini API configuration in `backend/.env`.
- **Voice stops:** Press the microphone button to start it again. Browser interruptions, tab suspension, microphone disconnection, and speech-service errors can stop recognition.

## Scope and limitations

This is the first integrated browser voice engine. It does not add an always-on Windows service, a wake word (`NOVA`), speaker recognition, offline STT/TTS, real-time streaming audio, or Android voice support. Those require separate native/platform components and security design. Voice recognition is not an authentication factor and must not authorize sensitive actions.
