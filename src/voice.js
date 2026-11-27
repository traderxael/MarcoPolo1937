import { S } from './state.js';

let activeAudio = null;
let lastSpokenId = '';
let cachedSpanishVoice = null;

function pickSpanishVoice() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (voices.length === 0) return cachedSpanishVoice;

  const esVoices = voices.filter(v => (v.lang || '').toLowerCase().startsWith('es'));
  if (esVoices.length === 0) return null;

  // Priorizar voces naturales/neurales o castellano/latino claras
  const scored = esVoices.map(v => {
    const name = (v.name || '').toLowerCase();
    const lang = (v.lang || '').toLowerCase();
    let score = 0;
    if (name.includes('natural') || name.includes('neural') || name.includes('google') || name.includes('microsoft')) score += 4;
    if (name.includes('alvaro') || name.includes('jorge') || name.includes('pablo') || name.includes('diego')) score += 3;
    if (lang === 'es-es') score += 2;
    else if (lang === 'es-mx' || lang === 'es-419' || lang === 'es-ar') score += 1;
    return { v, score };
  });
  scored.sort((a, b) => b.score - a.score);
  cachedSpanishVoice = scored[0].v;
  return cachedSpanishVoice;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  window.speechSynthesis.onvoiceschanged = () => { cachedSpanishVoice = null; pickSpanishVoice(); };
}

export function stopNarration() {
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch (_) {}
    activeAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try { window.speechSynthesis.cancel(); } catch (_) {}
  }
  S.voiceDucking = false;
  lastSpokenId = '';
}

/**
 * Reproduce narración en español:
 * 1) Si existe audio pregrabado en manifest.lock.json -> voices[key], lo reproduce.
 * 2) Si no existe, utiliza window.speechSynthesis en español automáticamente.
 */
export function speakNarration(key, text, opts = {}) {
  const cleanText = (text || '').trim();
  const id = `${key || 'sub'}:${cleanText.slice(0, 48)}`;
  if (!cleanText && !key) return;
  if (opts.priority === 'radio' && S.cinematic) return;
  if (opts.dedupe && lastSpokenId === id) return;

  stopNarration();
  lastSpokenId = id;

  const vol = Math.max(0, Math.min(1, S.voiceVol ?? 0.95));
  if (S.muted || vol <= 0.01) return;

  const audioUrl = key ? S.manifestLock?.voices?.[key] : null;
  if (audioUrl) {
    try {
      const audio = new Audio(audioUrl);
      audio.volume = vol;
      activeAudio = audio;
      S.voiceDucking = true;
      audio.onended = () => {
        if (activeAudio === audio) activeAudio = null;
        S.voiceDucking = false;
        if (opts.onEnd) opts.onEnd();
      };
      audio.onerror = () => {
        if (activeAudio === audio) activeAudio = null;
        speakWithSpeechSynthesis(cleanText, vol, opts);
      };
      audio.play().catch(() => {
        if (activeAudio === audio) activeAudio = null;
        speakWithSpeechSynthesis(cleanText, vol, opts);
      });
      return;
    } catch (_) {
      // Fallback a SpeechSynthesis
    }
  }

  speakWithSpeechSynthesis(cleanText, vol, opts);
}

function speakWithSpeechSynthesis(text, vol, opts = {}) {
  if (!text || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    S.voiceDucking = false;
    return;
  }
  try {
    const utter = new SpeechSynthesisUtterance(text);
    const voice = pickSpanishVoice();
    if (voice) {
      utter.voice = voice;
      utter.lang = voice.lang;
    } else {
      utter.lang = 'es-ES';
    }
    utter.volume = vol;
    utter.rate = opts.rate ?? 0.96;
    utter.pitch = opts.pitch ?? 0.94;
    S.voiceDucking = true;
    utter.onend = () => {
      S.voiceDucking = false;
      if (opts.onEnd) opts.onEnd();
    };
    utter.onerror = () => {
      S.voiceDucking = false;
    };
    window.speechSynthesis.speak(utter);
  } catch (_) {
    S.voiceDucking = false;
  }
}
