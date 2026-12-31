# OnAir — English speaking coach

A responsive React app for adult English learners who want clearer, more confident, broadcast-style speech. It includes a recording studio, a 12-week / 90-day roadmap, pronunciation lessons, sentence shadowing, delivery variations, and local progress tracking.

## Run

```sh
npm install
npm run dev
```

The app runs on port **5173**. The API runs on **3001** and Vite proxies `/api` to it. For a production build:

```sh
npm run build
npm start
```

The production server serves the built app and API on port 3001 (or `PORT`). Microphone access requires HTTPS or localhost.

## What works without API keys

- Record and play back microphone audio, or upload an audio file.
- Browser speech recognition, when supported (Chrome/Edge are recommended).
- Manual transcript entry when speech recognition is unavailable.
- Local script word coverage, speaking pace, recording-level and pitch-range estimates.
- Bundled male US English model audio, with playback-speed controls.
- Sentence-by-sentence shadowing and interactive stress/intonation lessons.
- A 12-week, 60-session roadmap and saved progress on this device.

Local feedback is explicitly labeled. It is not a clinical pronunciation assessment or a replacement for an acoustic phoneme model. The app does not fabricate a pronunciation score.

## Optional AI services

Copy `.env.example` to `.env`, or enter keys in **Settings**. Keys entered in the interface remain in memory for the current visit and are never saved to local storage. Provider charges may apply.

- `OPENAI_API_KEY`: Whisper transcription, GPT-4o-mini coaching, and the male Onyx model voice.
- `ELEVENLABS_API_KEY`: Create a voice clone from the learner’s own sample and synthesize corrected scripts in that voice.

Voice creation requires explicit consent. Audio is sent only when the learner requests AI transcription, AI analysis, or voice creation. The app stores a voice ID locally, not the audio sample. The learner can use their original recording for comparison without any external service.

## Audio attribution

Bundled reference audio uses the Piper `en_US-joe-medium` voice, trained on the OHF Voice dataset (CC0). Model card: https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US/joe/medium. The model is not bundled in the app; only generated reference clips are included.

## Privacy

Sessions and preferences are stored in local storage on the device. No account is required. The app does not silently upload recordings. Browser speech recognition may use the browser vendor’s speech service; use manual transcript entry or a local recording if that is a concern.
