import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
app.use(express.json({ limit: '1mb' }));

const openaiKey = (req) => process.env.OPENAI_API_KEY || req.header('x-openai-key');
const elevenKey = (req) => process.env.ELEVENLABS_API_KEY || req.header('x-elevenlabs-key');
const forwardError = (res, error, fallback = 'The AI service could not complete this request.') => {
  console.error('[AI]', error.message);
  res.status(502).json({ error: fallback, detail: error.message });
};

app.get('/api/status', (req, res) => res.json({ ai: Boolean(openaiKey(req)), voiceCloning: Boolean(elevenKey(req)), localCoach: true }));

app.post('/api/transcribe', upload.single('audio'), async (req, res) => {
  const key = openaiKey(req);
  if (!key) return res.status(503).json({ error: 'Connect an OpenAI API key in Settings to enable AI transcription.' });
  if (!req.file) return res.status(400).json({ error: 'Please provide an audio recording.' });
  try {
    const form = new FormData();
    form.append('file', new Blob([req.file.buffer], { type: req.file.mimetype }), req.file.originalname || 'recording.webm');
    form.append('model', 'whisper-1');
    form.append('language', 'en');
    form.append('response_format', 'json');
    const response = await fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form });
    const data = await response.json();
    if (!response.ok) return res.status(response.status).json({ error: data.error?.message || 'Transcription failed. Check your API key and try again.' });
    res.json({ transcript: data.text || '' });
  } catch (error) { forwardError(res, error, 'Could not transcribe this recording. Please try again.'); }
});

app.post('/api/analyze', async (req, res) => {
  const key = openaiKey(req);
  if (!key) return res.status(503).json({ error: 'Connect an OpenAI API key in Settings to enable AI feedback.' });
  const { transcript, script, duration, acoustic } = req.body;
  if (!transcript || typeof transcript !== 'string') return res.status(400).json({ error: 'A transcript is needed for feedback.' });
  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'gpt-4o-mini', response_format: { type: 'json_object' }, temperature: 0.3, messages: [
        { role: 'system', content: 'You are OnAir, an encouraging English pronunciation and broadcast-speaking coach for an adult male learner. Return ONLY a JSON object with: match (integer 0-100, transcript word coverage of target; null for free speech), wpm (integer or null), feedback (array of 3-5 objects, each with title, text, type where type is good, improve or tip), stressWords (array of 3-6 words to emphasize), corrected (the corrected target text or cleaned transcript), and caveat (a brief note that transcript-based feedback cannot verify phoneme accuracy or pitch without acoustic analysis). Do not claim to hear the audio when only transcript and basic acoustic metrics are available. Explain word stress, sentence stress, weak forms, connected speech, and intonation in actionable plain English. Use US broadcast English; do not erase the learner’s identity. Keep feedback specific, kind and concise.' },
        { role: 'user', content: JSON.stringify({ transcript, script, duration, acoustic }) },
      ] }),
    });
    const data = await response.json();
    if (!response.ok) return res.status(response.status).json({ error: data.error?.message || 'AI analysis failed. Check your API key and try again.' });
    const result = JSON.parse(data.choices[0].message.content);
    res.json({ ...result, source: 'ai', transcript });
  } catch (error) { forwardError(res, error, 'AI analysis is temporarily unavailable. Your local coach is still ready.'); }
});

app.post('/api/model/speak', async (req, res) => {
  const key = openaiKey(req);
  if (!key) return res.status(503).json({ error: 'Connect an OpenAI API key to enable the AI model voice.' });
  const { text, rate } = req.body;
  if (!text || typeof text !== 'string') return res.status(400).json({ error: 'A script is required.' });
  try {
    const response = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'tts-1', voice: 'onyx', input: text.slice(0, 4096), speed: Math.min(1.25, Math.max(0.75, Number(rate) || 0.9)) }),
    });
    if (!response.ok) { const data = await response.json(); return res.status(response.status).json({ error: data.error?.message || 'Model voice playback failed.' }); }
    res.type('audio/mpeg').send(Buffer.from(await response.arrayBuffer()));
  } catch (error) { forwardError(res, error, 'Model voice playback is temporarily unavailable.'); }
});

app.post('/api/voice/clone', upload.single('audio'), async (req, res) => {
  const key = elevenKey(req);
  if (!key) return res.status(503).json({ error: 'Connect an ElevenLabs API key in Settings to create a voice profile.' });
  if (!req.file) return res.status(400).json({ error: 'Please record or upload a clear voice sample first.' });
  try {
    const form = new FormData();
    form.append('name', 'OnAir — My speaking voice');
    form.append('description', 'My own voice, provided with consent for English shadowing practice.');
    form.append('files', new Blob([req.file.buffer], { type: req.file.mimetype }), req.file.originalname || 'voice-sample.webm');
    form.append('remove_background_noise', 'true');
    const response = await fetch('https://api.elevenlabs.io/v1/voices/add', { method: 'POST', headers: { 'xi-api-key': key }, body: form });
    const data = await response.json();
    if (!response.ok) return res.status(response.status).json({ error: data.detail?.message || data.detail || 'Voice creation failed. Check your API key and plan.' });
    res.json({ voiceId: data.voice_id, name: 'My voice' });
  } catch (error) { forwardError(res, error, 'Voice creation is temporarily unavailable.'); }
});

app.post('/api/voice/speak', async (req, res) => {
  const key = elevenKey(req);
  if (!key) return res.status(503).json({ error: 'Connect an ElevenLabs API key in Settings to hear your own voice.' });
  const { voiceId, text } = req.body;
  if (!voiceId || !text) return res.status(400).json({ error: 'A voice profile and script are required.' });
  try {
    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
      method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, model_id: 'eleven_multilingual_v2', voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.3 } }),
    });
    if (!response.ok) { const data = await response.json(); return res.status(response.status).json({ error: data.detail?.message || data.detail || 'Voice playback failed.' }); }
    res.type('audio/mpeg').send(Buffer.from(await response.arrayBuffer()));
  } catch (error) { forwardError(res, error, 'Voice playback is temporarily unavailable.'); }
});

app.use(express.static(path.join(root, 'dist')));
app.get('/{*path}', (req, res) => res.sendFile(path.join(root, 'dist/index.html')));
app.use((err, req, res, next) => { console.error(err.message); res.status(500).json({ error: 'Something went wrong. Please try again.' }); });
app.listen(process.env.PORT || 3001, '0.0.0.0', () => console.log(`OnAir API running on port ${process.env.PORT || 3001}`));
