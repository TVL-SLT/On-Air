const tokenize = (text) => (text.toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g) || []);

export function localFeedback(transcript, script, duration = 0, acoustic = null) {
  const target = tokenize(script);
  const said = tokenize(transcript);
  const set = new Set(said);
  const matched = target.filter(word => set.has(word));
  const match = target.length ? Math.round(matched.length / target.length * 100) : null;
  const missing = [...new Set(target.filter(word => !set.has(word)))];
  const wpm = duration > 0 ? Math.round(said.length / (duration / 60)) : null;
  const feedback = [];
  if (said.length && !target.length) feedback.push({ title: 'A useful first step', text: `You spoke ${said.length} words. In free speech, focus on clear thought groups and meaningful pauses. There is no script accuracy score for spontaneous speech.`, type: 'good' });
  if (said.length && target.length) {
    if (match >= 85) feedback.push({ title: 'Strong script accuracy', text: `You included ${match}% of the target words. Keep that clarity while adding more natural emphasis.`, type: 'good' });
    else feedback.push({ title: 'Check the words you missed', text: missing.length ? `Listen again for: ${missing.slice(0, 6).join(', ')}. Read one short phrase at a time.` : 'Try a slower read and focus on the meaning of each phrase.', type: 'improve' });
  } else if (!said.length) feedback.push({ title: 'Add a transcript for word-level feedback', text: 'This browser did not provide speech recognition. Add what you said below, or connect AI transcription in Settings.', type: 'improve' });
  if (wpm) {
    if (wpm < 110) feedback.push({ title: 'Build a steady flow', text: `Your pace was about ${wpm} words per minute. Aim for 130–160 WPM for news reading; connect short words and avoid pausing after every word.`, type: 'improve' });
    else if (wpm > 180) feedback.push({ title: 'Give important words room', text: `Your pace was about ${wpm} words per minute. Slow slightly, especially at sentence endings, so key words have time to land.`, type: 'improve' });
    else feedback.push({ title: 'A natural broadcast pace', text: `You spoke at about ${wpm} words per minute — within the 130–160 WPM practice range. Keep your pauses meaningful.`, type: 'good' });
  }
  if (acoustic && acoustic.rms !== undefined) {
    feedback.push({ title: acoustic.rms < 0.012 ? 'Move a little closer to the mic' : 'Clear recording level', text: acoustic.rms < 0.012 ? 'The recording is quiet. Move closer to your microphone and try again in a quiet room.' : 'Your recording has a usable signal level. A quiet room and a consistent microphone distance help you hear your progress.', type: acoustic.rms < 0.012 ? 'improve' : 'good' });
    if (acoustic.pitchMedian && acoustic.duration >= 3) feedback.push({ title: acoustic.pitchRange < 18 ? 'Let your pitch move a little more' : 'Your pitch has natural movement', text: `Your estimated pitch center is ${acoustic.pitchMedian} Hz, with about ${acoustic.pitchRange} Hz of variation. ${acoustic.pitchRange < 18 ? 'Try a gentle rise on an unfinished thought and a fall at the end of a statement.' : 'Keep that variation purposeful: emphasize meaning, not every word.'} This is an acoustic estimate, not a diagnosis.`, type: acoustic.pitchRange < 18 ? 'improve' : 'good' });
  }
  feedback.push({ title: 'Practice your sentence endings', text: 'Let pitch fall gently at the end of each statement. Pause briefly at full stops, and stress the important content words.', type: 'tip' });
  return { source: 'local', match: said.length ? match : null, wpm, missing, feedback, transcript, targetWords: target.length, spokenWords: said.length, acoustic };
}

export const formatTime = (seconds) => `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`;

export function getDayKey(date = new Date()) {
  return date.toLocaleDateString('en-CA');
}

export function getStreak(sessions) {
  const days = new Set(sessions.map(s => getDayKey(new Date(s.date))));
  let streak = 0;
  const date = new Date();
  if (!days.has(getDayKey(date))) date.setDate(date.getDate() - 1);
  while (days.has(getDayKey(date))) { streak++; date.setDate(date.getDate() - 1); }
  return streak;
}

export async function analyzeAudio(blob) {
  try {
    const context = new (window.AudioContext || window.webkitAudioContext)();
    const buffer = await context.decodeAudioData(await blob.arrayBuffer());
    const data = buffer.getChannelData(0);
    let sum = 0; let peak = 0; let silent = 0;
    const step = Math.max(1, Math.floor(data.length / 16000));
    let count = 0;
    for (let i = 0; i < data.length; i += step) { const v = data[i]; sum += v * v; peak = Math.max(peak, Math.abs(v)); if (Math.abs(v) < 0.008) silent++; count++; }
    const rms = Math.sqrt(sum / Math.max(count, 1));
    const pitches = [];
    const factor = Math.max(1, Math.floor(buffer.sampleRate / 12000));
    const rate = buffer.sampleRate / factor;
    const frameSize = 512;
    const frameStep = Math.max(frameSize * factor, Math.floor(data.length / 80));
    for (let start = 0; start + frameSize * factor < data.length; start += frameStep) {
      const frame = new Float32Array(frameSize);
      let energy = 0;
      for (let j = 0; j < frameSize; j++) { frame[j] = data[start + j * factor]; energy += frame[j] * frame[j]; }
      if (Math.sqrt(energy / frameSize) < 0.012) continue;
      let best = 0; let lagBest = 0;
      for (let lag = Math.floor(rate / 350); lag <= Math.ceil(rate / 70); lag++) {
        let dot = 0; let a = 0; let b = 0;
        for (let j = 0; j < frameSize - lag; j++) { dot += frame[j] * frame[j + lag]; a += frame[j] * frame[j]; b += frame[j + lag] * frame[j + lag]; }
        const corr = dot / Math.sqrt(a * b || 1);
        if (corr > best) { best = corr; lagBest = lag; }
      }
      if (best > 0.65 && lagBest) pitches.push(rate / lagBest);
    }
    pitches.sort((a, b) => a - b);
    const pitchMedian = pitches.length ? Math.round(pitches[Math.floor(pitches.length / 2)]) : null;
    const pitchRange = pitches.length > 3 ? Math.round(pitches[Math.floor(pitches.length * 0.9)] - pitches[Math.floor(pitches.length * 0.1)]) : 0;
    await context.close();
    return { rms, peak, silentPercent: Math.round(silent / Math.max(count, 1) * 100), duration: buffer.duration, pitchMedian, pitchRange };
  } catch { return null; }
}
