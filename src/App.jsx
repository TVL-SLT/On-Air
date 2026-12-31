import React, { useEffect, useRef, useState } from 'react';
import { Activity, ArrowDown, ArrowRight, ArrowUpRight, AudioLines, Bell, BookOpen, CalendarDays, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Clock3, Download, Flame, Headphones, Info, Lightbulb, LoaderCircle, LockKeyhole, Menu, Mic, MoreHorizontal, Pause, Play, Radio, RotateCcw, Route, Settings2, ShieldCheck, Sparkles, Square, Target, TrendingUp, Upload, UserRound, Volume2, WandSparkles, X, Zap } from 'lucide-react';
import { scripts, weeks, lessons, focusDetails } from './data.js';
const AUDIO_BASE = import.meta.env.BASE_URL + 'audio/';
const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '');
import { localFeedback, formatTime, getDayKey, getStreak, analyzeAudio } from './coach.js';

const readSaved = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const navItems = [
  { id: 'studio', label: 'Practice studio', icon: Mic },
  { id: 'progress', label: 'My progress', icon: TrendingUp },
  { id: 'roadmap', label: '12-week roadmap', icon: Route },
];
const toolItems = [
  { id: 'profile', label: 'Voice profile', icon: AudioLines },
  { id: 'library', label: 'Pronunciation library', icon: BookOpen },
];
const allPages = [...navItems, ...toolItems];
const freePrompts = [
  'Tell me about a story from your day. What happened, why did it matter, and how did it end?',
  'Describe a place you know well. What would a listener notice first, and what makes it special?',
  'Explain one idea that could make your community better. Keep it clear, practical and confident.',
  'Introduce yourself as if you are opening a news program. Be warm, clear and natural.',
];
const bundledAudio = new Map([
  ...scripts.map(s => [s.text, `${AUDIO_BASE}script-${s.id}.ogg`]),
  ...lessons.map(l => [l.script, `${AUDIO_BASE}lesson-${l.id}.ogg`]),
  ...Object.entries(focusDetails).map(([key, value]) => [value.drill, `${AUDIO_BASE}focus-${key.toLowerCase().replaceAll(' ', '-')}.ogg`]),
  ...freePrompts.map((text, i) => [text, `${AUDIO_BASE}prompt${i ? `-${i + 1}` : ''}.ogg`]),
  ...scripts.flatMap(s => s.text.match(/[^.!?]+[.!?]/g).map((sentence, i) => [sentence.trim(), `${AUDIO_BASE}sentence-${s.id}-${i + 1}.ogg`])),
  ['I said today.', AUDIO_BASE + 'delivery-today.ogg'],
  ['I said today, not you.', AUDIO_BASE + 'delivery-you.ogg'],
  ['I didn’t say tomorrow. I said today.', AUDIO_BASE + 'delivery-contrast.ogg'],
  ['I said today, not tomorrow.', AUDIO_BASE + 'delivery-tomorrow.ogg'],
  ['I said today. I didn’t just think it.', AUDIO_BASE + 'delivery-said.ogg'],
  ['I said today. Someone else did not.', AUDIO_BASE + 'delivery-i.ogg'],
]);
const waveHeights = [10, 18, 13, 25, 33, 21, 42, 30, 52, 37, 61, 45, 73, 53, 83, 65, 94, 73, 58, 82, 98, 75, 55, 67, 89, 64, 46, 72, 56, 39, 58, 45, 69, 86, 61, 43, 54, 72, 49, 35, 55, 39, 27, 43, 31, 21, 32, 18, 24, 13, 19, 9];

function Brand({ small = false }) {
  return <div className={`brand ${small ? 'small' : ''}`}><span className="brand-mark"><i/><i/><i/><i/></span><span>onair<span className="brand-dot">.</span></span></div>;
}

function Waveform({ active = false, small = false, dark = false }) {
  return <div className={`waveform ${active ? 'active' : ''} ${small ? 'small' : ''} ${dark ? 'dark' : ''}`} aria-hidden="true">{waveHeights.map((height, i) => <i key={i} style={{ '--height': `${height}%`, '--delay': `${(i % 11) * -0.13}s`, '--speed': `${0.65 + (i % 7) * 0.11}s` }}/>)}</div>;
}

function App() {
  const [page, setPage] = useState('studio');
  const [mobileNav, setMobileNav] = useState(false);
  const [modal, setModal] = useState(null);
  const [toast, setToast] = useState(null);
  const [sessions, setSessions] = useState(() => readSaved('onair-sessions', []));
  const [settings, setSettings] = useState(() => readSaved('onair-settings', { accent: 'en-US', goal: 15, rate: 0.9, name: '' }));
  const [voiceId, setVoiceId] = useState(() => readSaved('onair-voice', ''));
  const [keys, setKeys] = useState({ openai: '', elevenlabs: '' });
  const [capabilities, setCapabilities] = useState({ ai: false, voiceCloning: false });
  const [scriptIndex, setScriptIndex] = useState(0);
  const [mode, setMode] = useState('read');
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [audioUrl, setAudioUrl] = useState('');
  const [audioBlob, setAudioBlob] = useState(null);
  const [transcript, setTranscript] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [busy, setBusy] = useState(false);
  const [playing, setPlaying] = useState('');
  const [recordError, setRecordError] = useState('');
  const [freeText, setFreeText] = useState(freePrompts[0]);
  const [selectedWeek, setSelectedWeek] = useState(1);
  const [libraryTab, setLibraryTab] = useState('All topics');
  const [openLesson, setOpenLesson] = useState('primary');
  const [consent, setConsent] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [sampleUrl, setSampleUrl] = useState('');
  const [sampleBlob, setSampleBlob] = useState(null);
  const [sampleRecording, setSampleRecording] = useState(false);
  const [savedCurrent, setSavedCurrent] = useState(false);
  const [tipIndex, setTipIndex] = useState(0);
  const [deliveryWord, setDeliveryWord] = useState('today');
  const dailyTips = [
    { title: <>Make the important<br/>words stand out.</>, text: 'Stress is more than volume. Give key words a little more time, clarity, and energy.', focus: 'Sentence rhythm' },
    { title: <>A clear ending<br/>makes a difference.</>, text: 'Let your pitch settle at the end of a statement. Finish the final consonant, then pause.', focus: 'Clear endings' },
    { title: <>Find the beat.<br/>Feel the rhythm.</>, text: 'English has a rhythm of strong and weak syllables. Let the small words fit between the beats.', focus: 'Word stress' },
  ];
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const recognitionRef = useRef(null);
  const recordingRef = useRef(false);
  const audioRef = useRef(null);
  const uploadRef = useRef(null);
  const sampleUploadRef = useRef(null);
  const sampleRecorderRef = useRef(null);
  const sampleStreamRef = useRef(null);
  const toastTimer = useRef(null);
  const script = scripts[scriptIndex];
  const currentWeek = Math.min(12, Math.floor(sessions.length / 5) + 1);
  const todaySessions = sessions.filter(s => getDayKey(new Date(s.date)) === getDayKey());
  const todayMinutes = todaySessions.reduce((n, s) => n + (s.duration || 0) / 60, 0);
  const streak = getStreak(sessions);

  useEffect(() => { localStorage.setItem('onair-sessions', JSON.stringify(sessions)); }, [sessions]);
  useEffect(() => { localStorage.setItem('onair-settings', JSON.stringify(settings)); }, [settings]);
  useEffect(() => { localStorage.setItem('onair-voice', JSON.stringify(voiceId)); }, [voiceId]);
  useEffect(() => {
    fetch(API_BASE + '/api/status', { headers: { 'x-openai-key': keys.openai, 'x-elevenlabs-key': keys.elevenlabs } }).then(r => r.json()).then(setCapabilities).catch(() => {});
  }, [keys]);
  useEffect(() => {
    if (!recording) return;
    const interval = setInterval(() => setElapsed(t => { if (t >= 119) { stopRecording(); return 120; } return t + 1; }), 1000);
    return () => clearInterval(interval);
  }, [recording]);
  useEffect(() => {
    if (!sampleRecording) return;
    const timer = setTimeout(() => stopSample(), 30000);
    return () => clearTimeout(timer);
  }, [sampleRecording]);
  useEffect(() => {
    const handler = (e) => {
      if (e.code === 'Space' && page === 'studio' && !modal && !['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(document.activeElement?.tagName)) { e.preventDefault(); if (recording) stopRecording(); else startRecording(); }
      if (e.key === 'Escape') { setModal(null); setMobileNav(false); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [page, modal, recording, mode]);
  useEffect(() => () => { window.speechSynthesis?.cancel(); streamRef.current?.getTracks().forEach(t => t.stop()); sampleStreamRef.current?.getTracks().forEach(t => t.stop()); }, []);

  function notify(message, type = 'success') {
    clearTimeout(toastTimer.current); setToast({ message, type }); toastTimer.current = setTimeout(() => setToast(null), 4500);
  }
  function navigate(next) { if (recording) stopRecording(); if (sampleRecording) stopSample(); stopPlayback(); setPage(next); setMobileNav(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  function stopPlayback() { window.speechSynthesis?.cancel(); if (audioRef.current) { audioRef.current.pause(); audioRef.current = null; } setPlaying(''); }
  function pickVoice() {
    const voices = window.speechSynthesis?.getVoices() || [];
    const lang = settings.accent;
    const preferred = voices.filter(v => v.lang.replace('_', '-') === lang);
    return preferred.find(v => /David|Daniel|Mark|Guy|James|Alex|George|Ryan|Male/i.test(v.name)) || preferred.find(v => !/female|Samantha|Victoria|Karen|Zira|Susan|Aria|Jenny/i.test(v.name)) || preferred[0] || voices.find(v => v.lang.startsWith('en')) || voices[0];
  }
  async function speak(text, id = 'model') {
    if (playing === id) { stopPlayback(); return; }
    stopPlayback();
    if (!text) return;
    if (id === 'model' && capabilities.ai) {
      try {
        const response = await fetch(API_BASE + '/api/model/speak', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-openai-key': keys.openai }, body: JSON.stringify({ text, rate: settings.rate }) });
        if (response.ok) { const blob = await response.blob(); playBlob(blob, id); return; }
      } catch { /* Use device speech if optional cloud playback fails. */ }
    }
    if (settings.accent === 'en-US' && bundledAudio.has(text)) {
      const audio = new Audio(bundledAudio.get(text)); audio.playbackRate = settings.rate; audio.preservesPitch = true; audioRef.current = audio;
      audio.onended = () => setPlaying(''); audio.onerror = () => { setPlaying(''); notify('Could not play the model audio. Please try again.', 'error'); };
      audio.play().then(() => setPlaying(id)).catch(() => notify('Playback was blocked. Tap play again to allow audio.', 'error')); return;
    }
    if (!('speechSynthesis' in window)) { notify('Speech playback is not supported in this browser. Try Chrome or Edge.', 'error'); return; }
    const utterance = new SpeechSynthesisUtterance(text);
    const voice = pickVoice(); if (voice) utterance.voice = voice;
    utterance.lang = settings.accent; utterance.rate = settings.rate; utterance.pitch = 0.9;
    utterance.onstart = () => setPlaying(id); utterance.onend = () => setPlaying(''); utterance.onerror = () => { setPlaying(''); notify('This device could not play speech. Try a different browser or connect AI in Settings.', 'error'); };
    window.speechSynthesis.speak(utterance); setPlaying(id);
  }
  function playBlob(blob, id) {
    const url = URL.createObjectURL(blob); const audio = new Audio(url); audioRef.current = audio;
    audio.onended = () => { setPlaying(''); URL.revokeObjectURL(url); }; audio.onerror = () => { setPlaying(''); notify('Audio playback failed. Please try again.', 'error'); };
    audio.play().then(() => setPlaying(id)).catch(() => notify('Playback was blocked. Tap play again to allow audio.', 'error'));
  }
  function playRecording(url = audioUrl) {
    if (playing === 'recording') { stopPlayback(); return; }
    if (!url) return; stopPlayback(); const audio = new Audio(url); audioRef.current = audio; audio.onended = () => setPlaying(''); audio.play().then(() => setPlaying('recording')).catch(() => notify('Could not play this recording.', 'error'));
  }
  async function startRecording() {
    if (recording) return;
    stopPlayback(); setRecordError(''); setFeedback(null); setSavedCurrent(false); setTranscript(''); setAudioUrl(''); setAudioBlob(null); setElapsed(0);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone access needs a secure connection (HTTPS) and a supported browser. You can upload an audio file instead.');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      streamRef.current = stream;
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm';
      const recorder = new MediaRecorder(stream, MediaRecorder.isTypeSupported(mime) ? { mimeType: mime } : undefined);
      recorderRef.current = recorder; const chunks = [];
      recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      recorder.onstop = () => { const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }); setAudioBlob(blob); setAudioUrl(URL.createObjectURL(blob)); stream.getTracks().forEach(t => t.stop()); };
      recorder.start(); recordingRef.current = true; setRecording(true);
      const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (Recognition) {
        const recognition = new Recognition(); recognition.lang = settings.accent; recognition.continuous = true; recognition.interimResults = true;
        recognition.onresult = e => { let text = ''; for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript + ' '; setTranscript(text.trim()); };
        recognition.onerror = e => { if (e.error !== 'no-speech' && e.error !== 'aborted') notify('Live transcription is unavailable. Your audio is still recording; you can add a transcript afterward.', 'info'); };
        recognitionRef.current = recognition; try { recognition.start(); } catch { /* Recording still works without speech recognition. */ }
      }
    } catch (error) { setRecordError(error.name === 'NotAllowedError' ? 'Microphone permission was denied. Allow it in your browser, or upload an audio file below.' : error.message || 'Could not access your microphone. Try uploading audio instead.'); notify('Microphone unavailable. You can upload an audio file instead.', 'error'); }
  }
  function stopRecording() {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop();
    try { recognitionRef.current?.stop(); } catch { /* Already stopped. */ }
    recordingRef.current = false; setRecording(false);
  }
  async function uploadAudio(file) {
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) { notify('Please choose an audio file smaller than 25 MB.', 'error'); return; }
    stopPlayback(); setAudioBlob(file); setAudioUrl(URL.createObjectURL(file)); setTranscript(''); setFeedback(null); setSavedCurrent(false); setRecordError('');
    const acoustic = await analyzeAudio(file); if (acoustic) setElapsed(Math.round(acoustic.duration));
    notify('Audio added. Analyze it, or enter a transcript for word-level feedback.');
  }
  async function analyze() {
    if (!audioBlob && !transcript.trim()) { notify('Record or upload audio, or enter a transcript first.', 'error'); return; }
    setBusy(true); setSavedCurrent(false);
    try {
      let text = transcript.trim(); let acoustic = audioBlob ? await analyzeAudio(audioBlob) : null;
      if (acoustic?.duration && !elapsed) setElapsed(Math.round(acoustic.duration));
      if (!text && audioBlob && capabilities.ai) {
        const form = new FormData(); form.append('audio', audioBlob, 'recording.webm');
        const res = await fetch(API_BASE + '/api/transcribe', { method: 'POST', headers: { 'x-openai-key': keys.openai }, body: form }); const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Transcription failed.'); text = data.transcript; setTranscript(text);
      }
      const target = mode === 'free' ? '' : script.text;
      let result = localFeedback(text, target, elapsed, acoustic);
      if (capabilities.ai && text) {
        const res = await fetch(API_BASE + '/api/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-openai-key': keys.openai }, body: JSON.stringify({ transcript: text, script: target, duration: elapsed, acoustic }) });
        const data = await res.json(); if (res.ok) result = { ...result, ...data }; else notify(data.error || 'AI feedback is unavailable; showing local feedback.', 'info');
      }
      setFeedback(result); notify(capabilities.ai ? 'Your AI coaching feedback is ready.' : 'Your local coaching feedback is ready.');
    } catch (error) { notify(error.message || 'Could not analyze audio. Please try again.', 'error'); }
    finally { setBusy(false); }
  }
  function saveSession() {
    if (savedCurrent) return;
    const entry = { id: Date.now(), date: new Date().toISOString(), script: mode === 'free' ? 'Free speech practice' : script.title, duration: elapsed || 0, match: feedback?.match ?? null, wpm: feedback?.wpm ?? null, mode };
    setSessions(s => [entry, ...s]); setSavedCurrent(true); notify('Session saved. A little better, every day!');
  }
  function changeScript(direction = 1) { if (recording) { notify('Stop your recording before changing the script.', 'info'); return; } stopPlayback(); if (mode === 'free') { const index = freePrompts.indexOf(freeText); setFreeText(freePrompts[(index + direction + freePrompts.length) % freePrompts.length]); } else setScriptIndex(i => (i + direction + scripts.length) % scripts.length); setFeedback(null); setSavedCurrent(false); }
  function switchMode(next) { if (next === mode) return; if (recording) { notify('Stop your recording before switching practice modes.', 'info'); return; } stopPlayback(); setMode(next); setFeedback(null); setSavedCurrent(false); setAudioUrl(''); setAudioBlob(null); setTranscript(''); setElapsed(0); setRecordError(''); }
  async function ownVoice() {
    if (!voiceId) { navigate('profile'); notify('Record a voice sample to enable your own-voice shadowing.', 'info'); return; }
    if (!capabilities.voiceCloning) { setModal('settings'); notify('Connect ElevenLabs to play your corrected script in your voice.', 'info'); return; }
    setBusy(true);
    try {
      const response = await fetch(API_BASE + '/api/voice/speak', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-elevenlabs-key': keys.elevenlabs }, body: JSON.stringify({ voiceId, text: feedback?.corrected || (mode === 'free' ? transcript || freeText : script.text) }) });
      if (!response.ok) { const data = await response.json(); throw new Error(data.error); } playBlob(await response.blob(), 'own');
    } catch (error) { notify(error.message || 'Could not play your voice.', 'error'); } finally { setBusy(false); }
  }
  async function startSample() {
    if (sampleRecording) { stopSample(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); sampleStreamRef.current = stream;
      const recorder = new MediaRecorder(stream); sampleRecorderRef.current = recorder; const chunks = [];
      recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      recorder.onstop = () => { const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }); setSampleBlob(blob); setSampleUrl(URL.createObjectURL(blob)); stream.getTracks().forEach(t => t.stop()); };
      recorder.start(); setSampleRecording(true);
    } catch { notify('Microphone access is needed to record a sample. You can upload an audio file instead.', 'error'); }
  }
  function stopSample() { if (sampleRecorderRef.current?.state !== 'inactive') sampleRecorderRef.current?.stop(); setSampleRecording(false); }
  async function cloneVoice() {
    if (!sampleBlob) { notify('Record or upload a voice sample first.', 'error'); return; }
    if (!consent) { notify('Please confirm that this is your own voice and you consent to voice creation.', 'error'); return; }
    if (!capabilities.voiceCloning) { setModal('settings'); notify('Add an ElevenLabs API key to enable voice matching.', 'info'); return; }
    setVoiceBusy(true);
    try {
      const form = new FormData(); form.append('audio', sampleBlob, 'voice-sample.webm');
      const res = await fetch(API_BASE + '/api/voice/clone', { method: 'POST', headers: { 'x-elevenlabs-key': keys.elevenlabs }, body: form }); const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Voice creation failed.'); setVoiceId(data.voiceId); notify('Your voice profile is ready. Try “Hear it in my voice” in the studio.');
    } catch (error) { notify(error.message || 'Could not create your voice profile.', 'error'); } finally { setVoiceBusy(false); }
  }
  function exportProgress() {
    const rows = [['Date', 'Session', 'Duration (seconds)', 'Script accuracy', 'Words per minute'], ...sessions.map(s => [new Date(s.date).toLocaleDateString(), s.script, s.duration, s.match ?? '', s.wpm ?? ''])];
    const csv = rows.map(row => row.map(v => `"${String(v).replaceAll('"', '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); const a = document.createElement('a'); a.href = url; a.download = 'onair-progress.csv'; a.click(); URL.revokeObjectURL(url); notify('Progress exported.');
  }

  const pageLabel = allPages.find(p => p.id === page)?.label || 'Practice studio';
  const heading = { studio: ['Speak clearly. Sound confident.', 'Build a natural, newscaster-ready voice — one practice at a time.'], progress: ['Every session is a step forward.', 'Real practice. Real progress. See how far your voice has come.'], roadmap: ['Three months. A stronger voice.', 'A practical 12-week journey from clear foundations to confident broadcast speech.'], profile: ['Your voice. Only clearer.', 'Make the model sound like you, not someone else.'], library: ['The little things that make you clear.', 'Explore the patterns behind natural English stress and intonation.'] }[page];

  return <div className="app-shell">
    {mobileNav && <button className="nav-backdrop" aria-label="Close navigation" onClick={() => setMobileNav(false)}/>}
    <aside className={`sidebar ${mobileNav ? 'open' : ''}`}>
      <button className="brand-button" onClick={() => navigate('studio')} aria-label="OnAir home"><Brand/></button>
      <button className="workspace-switch" onClick={() => setModal('settings')} aria-label="Workspace settings"><span className="workspace-avatar">Y</span><div><strong>Your workspace</strong><span>Personal learning space</span></div><ChevronDown size={15}/></button>
      <div className="nav-group-label">WORKSPACE</div>
      <nav aria-label="Main navigation">{navItems.map(item => <button key={item.id} className={`nav-item ${page === item.id ? 'active' : ''}`} onClick={() => navigate(item.id)}><item.icon size={19}/><span>{item.label}</span>{item.id === 'studio' && <span className="nav-dot"/>}</button>)}</nav>
      <div className="nav-group-label tools-label">YOUR TOOLS</div>
      <nav aria-label="Learning tools">{toolItems.map(item => <button key={item.id} className={`nav-item ${page === item.id ? 'active' : ''}`} onClick={() => navigate(item.id)}><item.icon size={19}/><span>{item.label}</span></button>)}</nav>
      <div className="sidebar-bottom"><div className="journey-card"><div className="journey-top"><span className="journey-icon"><Zap size={17} fill="currentColor"/></span><span>THE 90-DAY CHALLENGE</span></div><h3>Small steps.<br/>Big confidence.</h3><p>Your future voice starts today.</p><div className="journey-track">{Array.from({ length: 12 }, (_, i) => <i key={i} className={i < currentWeek ? 'filled' : ''}/>)}</div><div className="journey-bottom"><span>Week {currentWeek} of 12</span><button onClick={() => navigate('roadmap')} aria-label="View your 90-day challenge"><ArrowUpRight size={17}/></button></div></div>
      <button className="help-link" onClick={() => setModal('help')}><CircleHelp size={18}/><span>Help & shortcuts</span><span className="shortcut">?</span></button>
      <button className="user-profile" onClick={() => setModal('settings')}><span className="user-avatar"><UserRound size={20}/></span><span><strong>{settings.name || 'My profile'}</strong><small>English learner</small></span><Settings2 size={17}/></button></div>
    </aside>

    <div className="main-shell">
      <header className="topbar"><div className="breadcrumb"><button className="mobile-menu icon-button" onClick={() => setMobileNav(true)} aria-label="Open navigation"><Menu size={21}/></button><span>Workspace</span><ChevronRight size={14}/><strong>{pageLabel}</strong></div><div className="topbar-right"><span className="daily-pill"><Flame size={16}/><span>{streak ? `${streak} day streak` : 'A fresh start'}</span></span><span className="top-divider"/><button className="icon-button notification-button" aria-label="Notifications" onClick={() => setModal('notifications')}><Bell size={19}/><i/></button><button className="top-avatar" onClick={() => setModal('settings')} aria-label="Profile settings">{settings.name ? settings.name.slice(0, 2).toUpperCase() : 'ME'}</button></div></header>
      <main>
        <section className="page-heading"><div><div className="eyebrow"><span/> YOUR VOICE. ON AIR.</div><h1>{heading[0]}</h1><p>{heading[1]}</p></div><button className="button secondary plan-button" onClick={() => page === 'roadmap' ? setModal('goal') : navigate('roadmap')}><CalendarDays size={17}/>{page === 'roadmap' ? 'Set my goal' : 'View my 3-month plan'}<ArrowUpRight size={16}/></button></section>

        {page === 'studio' && <>
          <section className="stats-grid" aria-label="Practice statistics"><div className="stat-card"><div className="stat-icon orange"><Target size={22}/></div><div><span className="stat-label">Your 90-day journey</span><div className="stat-value">Week {currentWeek} <span>of 12</span></div></div><div className="mini-ring" style={{ '--progress': `${currentWeek / 12 * 100}%` }}><span>{currentWeek}<small>/12</small></span></div></div><div className="stat-card"><div className="stat-icon purple"><Clock3 size={21}/></div><div><span className="stat-label">Today’s practice</span><div className="stat-value">{Math.floor(todayMinutes)} <span>/ {settings.goal} min</span></div></div><div className="daily-bars" aria-hidden="true">{[30, 48, 36, 62, 48, 76, 100].map((h, i) => <i key={i} style={{ height: `${h}%` }} className={todayMinutes > 0 && i < Math.ceil(todayMinutes / settings.goal * 7) ? 'done' : ''}/>)}</div></div><div className="stat-card"><div className="stat-icon green"><AudioLines size={22}/></div><div><span className="stat-label">This week’s focus</span><div className="stat-value focus-value">{weeks[currentWeek - 1].focus.split(' & ')[0]} <span>& more</span></div></div><button className="stat-arrow" onClick={() => { setOpenLesson('primary'); navigate('library'); }} aria-label="Explore this week’s focus"><ArrowUpRight size={18}/></button></div></section>

          <div className="studio-grid"><section className="card practice-card"><div className="card-heading"><div><h2>Let’s hear you<span className="orange-text">.</span></h2><p>A little practice today. A clearer voice tomorrow.</p></div><span className="live-badge"><i/> LIVE PRACTICE</span></div>
            <div className="practice-tabs" role="tablist" aria-label="Practice mode"><button role="tab" aria-selected={mode === 'read'} className={mode === 'read' ? 'active' : ''} onClick={() => switchMode('read')}><BookOpen size={16}/>Read & record</button><button role="tab" aria-selected={mode === 'free'} className={mode === 'free' ? 'active' : ''} onClick={() => switchMode('free')}><Mic size={16}/>Free speech</button><button role="tab" aria-selected={mode === 'shadow'} className={mode === 'shadow' ? 'active' : ''} onClick={() => switchMode('shadow')}><Headphones size={16}/>Shadowing<span className="new-badge">NEW</span></button></div>
            <div className="script-area"><div className="script-meta"><span><span className="script-dot"/>{mode === 'free' ? 'YOUR STORY' : script.category} <i/> {mode === 'free' ? 'OPEN PRACTICE' : script.level}</span><button onClick={() => changeScript()} aria-label={mode === 'free' ? 'Next free speech prompt' : 'Next practice script'} title={mode === 'free' ? 'Next free speech prompt' : 'Next practice script'} disabled={recording}><RotateCcw size={14}/><span>{mode === 'free' ? 'New prompt' : 'New script'}</span></button></div>
            {mode === 'free' ? <div className="free-prompt"><p>{freeText}</p><textarea aria-label="Your free speech transcript" placeholder="Speak freely, then add or edit your transcript here…" value={transcript} onChange={e => setTranscript(e.target.value)}/></div> : <p className="script-text">{script.text.split(/(\s+)/).map((word, i) => { const clean = word.replace(/[^a-zA-Z]/g, ''); return script.stress.includes(clean) ? <React.Fragment key={i}><mark>{word}</mark></React.Fragment> : <React.Fragment key={i}>{word}</React.Fragment>; })}</p>}
            <div className="script-footer"><span><Sparkles size={14}/> {mode === 'shadow' ? 'Listen, pause, then repeat with the same rhythm.' : 'Highlighted words are your natural stress points.'}</span><span>{mode === 'free' ? '1–2 min' : `${script.text.split(' ').length} words`}</span></div></div>
            {mode === 'shadow' && <div className="shadow-controls"><span><Headphones size={14}/> Listen to a sentence, then repeat it.</span><div>{script.text.match(/[^.!?]+[.!?]/g).map((sentence, i) => <button key={i} onClick={() => speak(sentence.trim(), `sentence-${i}`)}>{playing === `sentence-${i}` ? <Pause size={13}/> : <Play size={13}/>}Sentence {i + 1}</button>)}</div></div>}
            <div className="focus-chips">{Object.keys(focusDetails).map((focus, index) => <button key={focus} onClick={() => setModal({ type: 'focus', focus })}><span className={`focus-dot dot-${index}`}/>{focus}<Info size={12}/></button>)}</div>
            <div className={`recording-area ${recording ? 'is-recording' : ''}`}><div className="recording-wave"><Waveform active={recording}/><span className="wave-time">{formatTime(elapsed)}</span></div><div className="recording-actions"><button className="record-button" onClick={recording ? stopRecording : startRecording} aria-label={recording ? 'Stop recording' : 'Start recording'}>{recording ? <Square size={21} fill="currentColor"/> : <Mic size={25}/>}</button><div className="record-label"><strong>{recording ? 'Listening to you…' : audioUrl ? 'Ready for a little feedback?' : 'Ready when you are.'}</strong><span>{recording ? 'Tap to stop • speak naturally' : audioUrl ? 'Listen back or analyze your recording' : <>Tap the mic or press <kbd>space</kbd> to record</>}</span></div><button className="button listen-button" onClick={() => speak(mode === 'free' ? freeText : script.text)}>{playing === 'model' ? <Pause size={16} fill="currentColor"/> : <Play size={16} fill="currentColor"/>}{playing === 'model' ? 'Pause example' : 'Listen to example'}</button></div>{recordError && <div className="inline-error"><Info size={15}/>{recordError}</div>}
            {audioUrl && <div className="recorded-actions"><button className="text-button" onClick={() => playRecording()}>{playing === 'recording' ? <Pause size={15}/> : <Play size={15}/>} {playing === 'recording' ? 'Pause my recording' : 'Play my recording'}</button><button className="button primary compact" onClick={analyze} disabled={busy}>{busy ? <LoaderCircle className="spin" size={15}/> : <Sparkles size={15}/>} {busy ? 'Analyzing…' : 'Analyze my speech'}</button></div>}
            {!audioUrl && mode === 'free' && transcript.trim() && <button className="button primary compact free-analyze" onClick={analyze} disabled={busy}><Sparkles size={15}/>{busy ? 'Analyzing…' : 'Analyze my speech'}</button>}
            </div><div className="practice-bottom"><span><LockKeyhole size={13}/> Audio stays on this device</span><button onClick={() => uploadRef.current?.click()}><Upload size={14}/> Upload audio</button><input ref={uploadRef} type="file" accept="audio/*" hidden onChange={e => uploadAudio(e.target.files?.[0])}/><button className="language" onClick={() => setModal('settings')} aria-label="Change reference accent"><span className="us-flag">{settings.accent === 'en-GB' ? '🇬🇧' : settings.accent === 'en-NG' ? '🇳🇬' : '🇺🇸'}</span>{settings.accent === 'en-GB' ? 'English (UK)' : settings.accent === 'en-NG' ? 'English (NG)' : 'English (US)'}<ChevronDown size={12}/></button></div>
          </section>

          <aside className="studio-aside"><section className="voice-card"><div className="voice-card-top"><span><Headphones size={15}/> THE ON-AIR STANDARD</span><span className="voice-spark"><Sparkles size={17}/></span></div><h2>Sound like you.<br/>Only clearer<span>.</span></h2><p>Hear a broadcast-style model.<br/>Then make it your own.</p><div className="model-wave"><Waveform dark small active={playing === 'model'}/></div><div className="model-controls"><button className="model-play" onClick={() => speak(script.text)} aria-label={playing === 'model' ? 'Pause model voice' : 'Play model voice'}>{playing === 'model' ? <Pause size={18} fill="currentColor"/> : <Play size={18} fill="currentColor"/>}</button><div><strong>Newscaster voice</strong><span>Male · {settings.accent === 'en-GB' ? 'British English' : settings.accent === 'en-NG' ? 'Nigerian English' : 'American English'}</span></div><select aria-label="Playback speed" value={settings.rate} onChange={e => { setSettings(s => ({ ...s, rate: Number(e.target.value) })); stopPlayback(); }}><option value="0.75">0.75×</option><option value="0.9">0.9×</option><option value="1">1×</option><option value="1.1">1.1×</option></select></div><div className="voice-match"><span><AudioLines size={16}/><span>{voiceId ? 'Your voice profile is ready' : 'Want to hear it in your voice?'}</span></span><button onClick={ownVoice}>{voiceId ? 'Hear my voice' : 'Set up'}<ArrowUpRight size={14}/></button></div></section>
          <section className="card tip-card"><div className="tip-heading"><span className="tip-icon"><Lightbulb size={18}/></span><span>THE LITTLE THINGS MATTER</span><button className="tip-number" onClick={() => setTipIndex(i => (i + 1) % 3)} aria-label="Next speaking tip">0{tipIndex + 1} / 03 <ChevronRight size={11}/></button></div><h3>{dailyTips[tipIndex].title}</h3><p>{dailyTips[tipIndex].text}</p><button onClick={() => setModal({ type: 'focus', focus: dailyTips[tipIndex].focus })}>Explore stress & intonation<ArrowRight size={16}/></button></section></aside></div>

          {feedback && <section className="card feedback-card"><div className="card-heading"><div><h2>Your coaching notes<span className="orange-text">.</span></h2><p>{feedback.source === 'ai' ? 'AI-assisted feedback · based on your transcript and recording level' : 'On-device coach · transcript and recording-level guidance'}</p></div><span className="feedback-badge"><Sparkles size={15}/>{feedback.source === 'ai' ? 'AI FEEDBACK' : 'LOCAL COACH'}</span></div><div className="feedback-summary"><div><span>Script word coverage</span><strong>{feedback.match === null ? '—' : `${feedback.match}%`}</strong><small>Not a pronunciation score</small></div><div><span>Speaking pace</span><strong>{feedback.wpm ? `${feedback.wpm}` : '—'} <small>{feedback.wpm ? 'WPM' : ''}</small></strong><small>News target: 130–160 WPM</small></div><div><span>Recording length</span><strong>{formatTime(elapsed)}</strong><small>Every attempt counts</small></div></div><div className="feedback-items">{feedback.feedback?.map((item, i) => <div className={`feedback-item ${item.type}`} key={i}><span>{item.type === 'good' ? <CheckCircle2 size={19}/> : item.type === 'tip' ? <Lightbulb size={19}/> : <Target size={19}/>}</span><div><h3>{item.title}</h3><p>{item.text}</p></div></div>)}</div><div className="transcript-edit"><label htmlFor="transcript">Your transcript <span>Correct it if speech recognition missed anything.</span></label><textarea id="transcript" value={transcript} onChange={e => setTranscript(e.target.value)} placeholder="Type what you said to get word-level guidance…"/><button className="text-button" onClick={analyze} disabled={busy}><RotateCcw size={14}/> Update feedback</button></div><div className="feedback-footer"><span><Info size={15}/>{feedback.caveat || 'Pitch and phoneme accuracy require a specialist acoustic model. These notes guide your practice; they are not a clinical assessment.'}</span><button className="button primary" onClick={saveSession} disabled={savedCurrent}>{savedCurrent ? <Check size={17}/> : <CheckCircle2 size={17}/>} {savedCurrent ? 'Session saved' : 'Save session'}</button></div></section>}

          <section className="card roadmap-preview"><div className="roadmap-preview-heading"><div><h2>Your 3-month roadmap</h2><p>Small, consistent steps to a voice you’re proud of.</p></div><button className="text-button" onClick={() => navigate('roadmap')}>View full plan<ArrowRight size={16}/></button></div><div className="phase-timeline">{[{ title: 'Build your foundation', weeks: 'WEEKS 1–4', desc: 'Stress, rhythm & clear sounds', icon: AudioLines }, { title: 'Sharpen your clarity', weeks: 'WEEKS 5–8', desc: 'Pronunciation & expression', icon: Target }, { title: 'Find your broadcast voice', weeks: 'WEEKS 9–12', desc: 'Flow, confidence & real-world practice', icon: Radio }].map((phase, i) => <button key={phase.title} className={`phase-item ${i === Math.floor((currentWeek - 1) / 4) ? 'current' : ''}`} onClick={() => { setSelectedWeek(i * 4 + 1); navigate('roadmap'); }}><span className="phase-icon"><phase.icon size={19}/></span><div><span className="phase-weeks">{phase.weeks}{i === Math.floor((currentWeek - 1) / 4) && <b>YOU ARE HERE</b>}</span><h3>{phase.title}</h3><p>{phase.desc}</p></div><ChevronRight size={17}/></button>)}</div></section>
          <footer className="page-footer"><span><Sparkles size={13}/> Progress, not perfection. Your voice is worth hearing.</span><button onClick={() => setModal('settings')}><span className="status-dot"/>{capabilities.ai ? 'AI connected' : 'On-device mode'}<ChevronRight size={13}/></button></footer>
        </>}

        {page === 'progress' && <div className="progress-page"><section className="stats-grid"><div className="stat-card"><div className="stat-icon orange"><Mic size={22}/></div><div><span className="stat-label">Sessions completed</span><div className="stat-value">{sessions.length} <span>/ 60</span></div></div></div><div className="stat-card"><div className="stat-icon purple"><Clock3 size={22}/></div><div><span className="stat-label">Total practice time</span><div className="stat-value">{Math.floor(sessions.reduce((n, s) => n + (s.duration || 0) / 60, 0))} <span>min</span></div></div></div><div className="stat-card"><div className="stat-icon green"><Flame size={22}/></div><div><span className="stat-label">Current streak</span><div className="stat-value">{streak} <span>days</span></div></div></div></section><section className="card progress-chart"><div className="card-heading"><div><h2>Your practice, in perspective.</h2><p>Consistency matters more than a perfect score.</p></div><button className="button secondary compact" onClick={exportProgress} disabled={!sessions.length}><Download size={16}/>Export progress</button></div>{sessions.length ? <><div className="chart-bars">{Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); const entries = sessions.filter(s => getDayKey(new Date(s.date)) === getDayKey(d)); const mins = entries.reduce((n, s) => n + s.duration / 60, 0); return <div key={i}><span>{Math.round(mins)}m</span><i style={{ height: `${Math.max(5, Math.min(100, mins / settings.goal * 100))}%` }}/><small>{d.toLocaleDateString('en', { weekday: 'short' })}</small></div>; })}</div><p className="chart-caption">Practice minutes over the last 7 days · daily target {settings.goal} min</p></> : <div className="empty-state"><span><TrendingUp size={32}/></span><h3>Your first session starts the story.</h3><p>Record, get feedback and save a session to see your progress here.</p><button className="button primary" onClick={() => navigate('studio')}><Mic size={17}/>Start my first session</button></div>}</section><section className="card session-history"><div className="card-heading"><div><h2>Session history</h2><p>Your practice is saved on this device.</p></div><span className="neutral-badge">{sessions.length} sessions</span></div>{sessions.length ? <div className="history-list">{sessions.map(s => <div className="history-row" key={s.id}><span className="history-icon"><Mic size={18}/></span><div><strong>{s.script}</strong><span>{new Date(s.date).toLocaleDateString('en', { month: 'short', day: 'numeric' })} · {formatTime(s.duration)}</span></div><span>{s.match === null ? 'Free practice' : `${s.match}% word coverage`}</span><CheckCircle2 size={18}/></div>)}</div> : <div className="history-empty"><Clock3 size={20}/><span>No sessions yet. Your next {settings.goal} minutes can change that.</span></div>}</section></div>}

        {page === 'roadmap' && <div className="roadmap-page"><section className="roadmap-banner"><div><span className="eyebrow">YOUR 90-DAY CHALLENGE</span><h2>Consistency beats perfection.</h2><p>{settings.goal} minutes a day. 5 days a week. A stronger voice in 12 weeks.</p></div><div className="roadmap-banner-progress"><div className="large-ring" style={{ '--progress': `${currentWeek / 12 * 100}%` }}><span>{currentWeek}<small>of 12 weeks</small></span></div><span>{sessions.length} / 60 sessions completed</span></div></section><div className="week-grid">{weeks.map(w => <button key={w.week} className={`week-card ${selectedWeek === w.week ? 'selected' : ''} ${w.week < currentWeek ? 'completed' : ''}`} onClick={() => setSelectedWeek(w.week)}><div><span>WEEK {String(w.week).padStart(2, '0')}</span>{w.week < currentWeek ? <CheckCircle2 size={18}/> : w.week === currentWeek ? <span className="current-badge">CURRENT</span> : <ChevronRight size={17}/>}</div><h3>{w.title}</h3><p>{w.focus}</p><span className="week-phase">{w.phase}</span></button>)}</div><section className="card week-detail"><div className="card-heading"><div><span className="eyebrow">WEEK {String(selectedWeek).padStart(2, '0')} · {weeks[selectedWeek - 1].phase}</span><h2>{weeks[selectedWeek - 1].title}</h2><p>{weeks[selectedWeek - 1].description}</p></div><button className="button primary" onClick={() => { setScriptIndex((selectedWeek - 1) % scripts.length); navigate('studio'); }}><Mic size={17}/>Practice this week</button></div><div className="task-list">{weeks[selectedWeek - 1].tasks.map((task, i) => <div key={task}><span className={selectedWeek < currentWeek || (selectedWeek === currentWeek && i < sessions.length % 5) ? 'done' : ''}>{selectedWeek < currentWeek || (selectedWeek === currentWeek && i < sessions.length % 5) ? <Check size={15}/> : i + 1}</span><div><strong>{task}</strong><small>Day {i + 1} · {settings.goal} minutes</small></div><button className="icon-button" onClick={() => { setScriptIndex((selectedWeek + i - 1) % scripts.length); navigate('studio'); }} aria-label={`Practice ${task}`}><ArrowUpRight size={18}/></button></div>)}</div></section></div>}

        {page === 'profile' && <div className="profile-page"><section className="card profile-card"><div className="card-heading"><div><h2>Make the model sound like you.</h2><p>Record a clear sample, then hear corrected speech in your own voice.</p></div><span className="neutral-badge"><ShieldCheck size={15}/> YOUR VOICE, YOUR CHOICE</span></div><div className="profile-layout"><div className="profile-visual"><div className="profile-orb"><AudioLines size={52}/></div><h3>{voiceId ? 'Your voice profile is ready' : 'A familiar voice. A clearer you.'}</h3><p>{voiceId ? 'Your voice ID is saved on this device. Your audio sample is not stored by OnAir.' : 'A 20–30 second sample in a quiet room gives the best result.'}</p><span className="profile-status"><i/>{voiceId ? 'Voice matching enabled' : 'Voice matching not set up'}</span></div><div className="profile-form"><div className="field"><label>Reference accent</label><select value={settings.accent} onChange={e => setSettings(s => ({ ...s, accent: e.target.value }))}><option value="en-US">American English · General (US)</option><option value="en-GB">British English · Standard (UK)</option><option value="en-NG">Nigerian English · Broadcast (NG)</option></select></div><div className="field"><label>Read this sample aloud</label><div className="sample-script">“Good evening. Tonight, we’re looking at the stories that matter most. From the headlines to the people behind them, here’s what you need to know. I’m practicing clear English, with steady rhythm and natural emphasis. I want my voice to sound confident, warm, and easy to understand. Thank you for listening.”</div></div><div className="sample-controls"><button className={`button ${sampleRecording ? 'danger' : 'primary'}`} onClick={startSample}>{sampleRecording ? <Square size={17}/> : <Mic size={17}/>} {sampleRecording ? 'Stop sample' : 'Record my sample'}</button><button className="button secondary" onClick={() => sampleUploadRef.current?.click()}><Upload size={16}/>Upload</button><input ref={sampleUploadRef} type="file" accept="audio/*" hidden onChange={e => { const file = e.target.files?.[0]; if (file) { setSampleBlob(file); setSampleUrl(URL.createObjectURL(file)); } }}/></div>{sampleUrl && <button className="text-button" onClick={() => playRecording(sampleUrl)}><Play size={15}/>Play my sample</button>}<label className="consent"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)}/><span>This is my own voice. I consent to creating a voice profile for my practice.</span></label><button className="button primary full-width" onClick={cloneVoice} disabled={voiceBusy}>{voiceBusy ? <LoaderCircle size={17} className="spin"/> : <WandSparkles size={17}/>} {voiceBusy ? 'Creating your voice…' : 'Create my voice profile'}</button><p className="privacy-note"><LockKeyhole size={14}/> Voice creation uses ElevenLabs and requires an API key. Audio is sent only when you choose to create a profile.</p></div></div></section><section className="card profile-explainer"><div className="tip-icon"><Lightbulb size={20}/></div><div><h3>What does “in my voice” mean?</h3><p>Your sample is used to create a voice clone. The app can then read a corrected script in that voice so you can shadow it. It does not edit your original recording, and it never records or uploads without your action.</p></div><button className="text-button" onClick={() => setModal('settings')}>Connect AI<ArrowUpRight size={16}/></button></section></div>}

        {page === 'library' && <div className="library-page"><div className="library-intro"><div><h2>Understand it. Hear it. Make it yours.</h2><p>From syllable stress to sentence endings — the patterns that make English sound natural.</p></div><span className="neutral-badge"><BookOpen size={16}/>{lessons.length} practical lessons</span></div><div className="library-tabs">{['All topics', 'Word stress', 'Sentence stress', 'Intonation'].map(tab => <button key={tab} className={libraryTab === tab ? 'active' : ''} onClick={() => setLibraryTab(tab)}>{tab}</button>)}</div><div className="lesson-grid">{lessons.filter(l => libraryTab === 'All topics' || l.category === libraryTab).map((lesson, i) => <section className={`card lesson-card ${openLesson === lesson.id ? 'expanded' : ''}`} key={lesson.id}><button className="lesson-heading" onClick={() => setOpenLesson(openLesson === lesson.id ? '' : lesson.id)}><span className={`lesson-number ${lesson.category === 'Intonation' ? 'green' : lesson.category === 'Sentence stress' ? 'purple' : ''}`}>{String(i + 1).padStart(2, '0')}</span><div><span>{lesson.category}</span><h3>{lesson.title}</h3></div><ChevronDown size={18}/></button><p>{lesson.subtitle}</p><div className="lesson-example">{lesson.example}<button onClick={() => speak(lesson.script, `lesson-${lesson.id}`)} aria-label={`Listen to ${lesson.title}`}>{playing === `lesson-${lesson.id}` ? <Pause size={17}/> : <Play size={17}/>}</button></div>{openLesson === lesson.id && <div className="lesson-detail"><p>{lesson.explanation}</p><div><Lightbulb size={17}/><span>{lesson.drill}</span></div><button className="text-button" onClick={() => { setScriptIndex(i % scripts.length); navigate('studio'); }}>Try it in the studio<ArrowRight size={15}/></button></div>}</section>)}</div><section className="card delivery-card"><div><span className="eyebrow">SAME WORDS. DIFFERENT MEANING.</span><h2>One sentence, four ways to say it.</h2><p>Move the emphasis to change what your listener notices.</p></div><div className="delivery-options">{[{ word: 'I', text: 'I said today. Someone else did not.', note: 'Emphasize I to clarify who said it.' }, { word: 'said', text: 'I said today. I didn’t just think it.', note: 'Emphasize said to clarify that you spoke, not just thought.' }, { word: 'today', text: 'I said today, not tomorrow.', note: 'Emphasize today to contrast the date.' }, { word: 'you', text: 'I said today, not you.', note: 'Emphasize you to contrast the person.' }].map(item => <button key={item.word} className={deliveryWord === item.word ? 'selected' : ''} onClick={() => setDeliveryWord(item.word)}>{item.word}</button>)}</div><div className="delivery-example"><span>{deliveryWord === 'I' ? <><mark>I</mark> said today. Someone else did not.</> : deliveryWord === 'said' ? <>I <mark>said</mark> today. I didn’t just think it.</> : deliveryWord === 'today' ? <>I said <mark>today</mark>, not tomorrow.</> : <>I said today, not <mark>you</mark>.</>}</span><button onClick={() => speak(deliveryWord === 'I' ? 'I said today. Someone else did not.' : deliveryWord === 'said' ? 'I said today. I didn’t just think it.' : deliveryWord === 'today' ? 'I said today, not tomorrow.' : 'I said today, not you.', 'delivery')} aria-label="Listen to delivery variation">{playing === 'delivery' ? <Pause size={18}/> : <Play size={18}/>}</button></div><p className="delivery-note">{deliveryWord === 'I' ? 'Emphasize I to clarify who said it.' : deliveryWord === 'said' ? 'Emphasize said to clarify that you spoke, not just thought.' : deliveryWord === 'today' ? 'Emphasize today to contrast the date.' : 'Emphasize you to contrast the person.'}</p><button className="text-button" onClick={() => { setMode('free'); setFreeText(deliveryWord === 'I' ? 'I said today. Someone else did not.' : deliveryWord === 'said' ? 'I said today. I didn’t just think it.' : deliveryWord === 'today' ? 'I said today, not tomorrow.' : 'I said today, not you.'); navigate('studio'); }}>Practice this variation<ArrowRight size={16}/></button></section></div>}
      </main>
    </div>

    {toast && <div className={`toast ${toast.type}`} role="status">{toast.type === 'error' ? <Info size={19}/> : toast.type === 'info' ? <Lightbulb size={19}/> : <CheckCircle2 size={19}/>}<span>{toast.message}</span><button onClick={() => setToast(null)} aria-label="Dismiss notification"><X size={16}/></button></div>}
    {modal && <div className="modal-backdrop" onClick={() => setModal(null)}><section className={`modal ${modal === 'settings' ? 'settings-modal' : ''}`} role="dialog" aria-modal="true" aria-label={typeof modal === 'object' ? modal.focus : modal} onClick={e => e.stopPropagation()}><button className="modal-close icon-button" onClick={() => setModal(null)} aria-label="Close dialog"><X size={20}/></button>
      {modal === 'settings' && <><span className="modal-icon"><Settings2 size={24}/></span><h2>Make OnAir yours.</h2><p>Personalize your practice and connect optional AI tools.</p><div className="settings-fields"><div className="field"><label htmlFor="name">What should we call you?</label><input id="name" value={settings.name} placeholder="Your name (optional)" onChange={e => setSettings(s => ({ ...s, name: e.target.value }))}/></div><div className="field"><label>Daily practice goal</label><select value={settings.goal} onChange={e => setSettings(s => ({ ...s, goal: Number(e.target.value) }))}><option value="10">10 minutes · a gentle start</option><option value="15">15 minutes · recommended</option><option value="20">20 minutes · a little extra</option><option value="30">30 minutes · focused training</option></select></div><div className="field"><label>Reference accent</label><select value={settings.accent} onChange={e => setSettings(s => ({ ...s, accent: e.target.value }))}><option value="en-US">American English · General (US)</option><option value="en-GB">British English · Standard (UK)</option><option value="en-NG">Nigerian English · Broadcast (NG)</option></select></div></div><div className="settings-ai"><div><Sparkles size={18}/><h3>Connect AI <span>OPTIONAL</span></h3></div><p>Local practice works without keys. Connect OpenAI for transcription and AI coaching, and ElevenLabs for your own-voice shadowing.</p><div className="field"><label htmlFor="openai">OpenAI API key <span>{capabilities.ai ? 'Key added' : 'Not connected'}</span></label><input id="openai" type="password" autoComplete="off" placeholder="sk-…" value={keys.openai} onChange={e => setKeys(k => ({ ...k, openai: e.target.value }))}/></div><div className="field"><label htmlFor="elevenlabs">ElevenLabs API key <span>{capabilities.voiceCloning ? 'Key added' : 'Not connected'}</span></label><input id="elevenlabs" type="password" autoComplete="off" placeholder="Your ElevenLabs key" value={keys.elevenlabs} onChange={e => setKeys(k => ({ ...k, elevenlabs: e.target.value }))}/></div><p className="privacy-note"><LockKeyhole size={14}/> Keys stay in memory for this visit and are verified on first use. Audio is sent only when you request AI analysis or create a voice profile. Provider charges may apply.</p></div><button className="button primary full-width" onClick={() => { setModal(null); notify('Your preferences are saved.'); }}><Check size={17}/>Save preferences</button></>}
      {modal === 'help' && <><span className="modal-icon"><CircleHelp size={24}/></span><h2>A little help goes a long way.</h2><p>Here’s how to get the most out of OnAir.</p><div className="help-steps"><div><span>1</span><div><h3>Listen first</h3><p>Play the model, notice the stressed words and sentence endings.</p></div></div><div><span>2</span><div><h3>Make it your own</h3><p>Record the script or speak freely. Use a quiet room and a comfortable distance from the mic.</p></div></div><div><span>3</span><div><h3>Reflect, repeat, improve</h3><p>Analyze your recording, try the feedback, and save your session. Aim for {settings.goal} minutes a day.</p></div></div></div><div className="keyboard-tip"><kbd>space</kbd> Start / stop recording <kbd>esc</kbd> Close a dialog</div><p className="privacy-note">Bundled US male model: Piper / Joe (CC0). Optional AI voice: OpenAI Onyx.</p><button className="button primary full-width" onClick={() => setModal(null)}>Got it. Let’s practice.<ArrowRight size={17}/></button></>}
      {modal === 'notifications' && <><span className="modal-icon"><Bell size={24}/></span><h2>A little nudge for your voice.</h2><p>You’re right where you need to be.</p><div className="notification-item"><span className="stat-icon orange"><Sparkles size={21}/></span><div><h3>Your 90-day journey is ready.</h3><p>Start with word stress and clear vowels. Your first session is waiting.</p><small>Today</small></div></div><button className="button primary full-width" onClick={() => { setModal(null); navigate('studio'); }}>Go to practice<ArrowRight size={17}/></button></>}
      {modal === 'goal' && <><span className="modal-icon"><Target size={24}/></span><h2>Make a little time for your voice.</h2><p>A realistic daily goal makes consistency easier.</p><div className="goal-options">{[10, 15, 20, 30].map(n => <button className={settings.goal === n ? 'selected' : ''} key={n} onClick={() => setSettings(s => ({ ...s, goal: n }))}><strong>{n} min</strong><span>{n === 15 ? 'Recommended' : n === 10 ? 'A gentle start' : n === 20 ? 'A little extra' : 'Focused training'}</span>{settings.goal === n && <CheckCircle2 size={19}/>}</button>)}</div><button className="button primary full-width" onClick={() => { setModal(null); notify('Your daily goal is set. You’ve got this!'); }}>Set my goal<ArrowRight size={17}/></button></>}
      {typeof modal === 'object' && modal.type === 'focus' && <><span className="modal-icon"><AudioLines size={24}/></span><h2>{focusDetails[modal.focus].title}</h2><p>{focusDetails[modal.focus].description}</p><div className="focus-example">{focusDetails[modal.focus].example}</div><div className="focus-drill"><Lightbulb size={20}/><div><h3>Try this</h3><p>{focusDetails[modal.focus].drill}</p></div></div><button className="button primary full-width" onClick={() => speak(focusDetails[modal.focus].drill, 'focus')}><Volume2 size={17}/>{playing === 'focus' ? 'Pause example' : 'Listen to the example'}</button><button className="text-button modal-library" onClick={() => { setModal(null); navigate('library'); }}>Explore the pronunciation library<ArrowRight size={16}/></button></>}
    </section></div>}
  </div>;
}

export default App;
