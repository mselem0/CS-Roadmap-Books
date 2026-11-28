// Zero-token-overhead voice helpers for Chat:
// - On-device SpeechRecognition (Chrome/Safari Mac/iPadOS) -> sends plain text to Gemini (0 audio tokens)
// - MediaRecorder compressed audio fallback -> sends base64 inline_data for a single turn
// - Native speechSynthesis TTS for reading replies aloud

export function hasSpeechRecognition() {
  return typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function hasAudioRecorder() {
  return typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== 'undefined';
}

export function cleanForSpeech(md) {
  return String(md || '')
    .replace(/```[\s\S]*?```/g, ' الكود مكتوب قدامك في الشات. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/[*_~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatDuration(ms) {
  const sec = Math.max(0, Math.floor((ms || 0) / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function pickVoice(voices, text) {
  if (!Array.isArray(voices) || !voices.length) return null;
  const hasArabic = /[\u0600-\u06FF]/.test(text || '');
  if (hasArabic) {
    return (
      voices.find(v => /^ar-eg/i.test(v.lang)) ||
      voices.find(v => /^ar-sa/i.test(v.lang)) ||
      voices.find(v => /^ar/i.test(v.lang)) ||
      null
    );
  }
  return voices.find(v => /^en-us/i.test(v.lang)) || voices.find(v => /^en/i.test(v.lang)) || null;
}

export function stopSpeaking() {
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch { /* ignore */ }
}

export function speakText(text, { onStart, onEnd, onError } = {}) {
  const clean = cleanForSpeech(text);
  if (!clean || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return () => {};
  }
  stopSpeaking();
  const utter = new SpeechSynthesisUtterance(clean);
  const hasArabic = /[\u0600-\u06FF]/.test(clean);
  utter.lang = hasArabic ? 'ar-EG' : 'en-US';
  utter.rate = 1.04;
  const voice = pickVoice(window.speechSynthesis.getVoices?.() || [], clean);
  if (voice) utter.voice = voice;
  let finished = false;
  const done = cb => {
    if (finished) return;
    finished = true;
    cb?.();
  };
  utter.onstart = () => onStart?.();
  utter.onend = () => done(onEnd);
  utter.onerror = () => done(onError || onEnd);
  try {
    window.speechSynthesis.speak(utter);
  } catch {
    done(onError || onEnd);
  }
  return () => {
    finished = true;
    stopSpeaking();
  };
}

export function createSpeechSession({ lang = 'ar-EG', continuous = true, onInterim, onFinal, onEnd, onError } = {}) {
  const Ctor = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
  if (!Ctor) return null;
  const rec = new Ctor();
  rec.lang = lang;
  rec.interimResults = true;
  rec.continuous = continuous;
  let stopped = false;

  rec.onresult = e => {
    let interim = '';
    let finalText = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const chunk = e.results[i][0]?.transcript || '';
      if (e.results[i].isFinal) finalText += chunk + ' ';
      else interim += chunk;
    }
    if (interim.trim()) onInterim?.(interim.trim());
    if (finalText.trim()) onFinal?.(finalText.trim());
  };

  rec.onerror = e => {
    if (stopped) return;
    if (e.error === 'no-speech' || e.error === 'aborted') return;
    onError?.(e.error === 'not-allowed' ? 'اسمح بالمايك من إعدادات المتصفح.' : 'مشكلة في التعرف على الصوت.');
  };

  rec.onend = () => {
    if (!stopped) onEnd?.();
  };

  try {
    rec.start();
  } catch {
    onError?.('تعذر تشغيل المايك.');
    return null;
  }

  return {
    stop() {
      stopped = true;
      try { rec.stop(); } catch { /* ignore */ }
    },
    abort() {
      stopped = true;
      try { rec.abort(); } catch { /* ignore */ }
    },
  };
}

function pickAudioMime() {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return '';
  for (const m of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return '';
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const s = String(r.result || '');
      const idx = s.indexOf(',');
      resolve(idx >= 0 ? s.slice(idx + 1) : s);
    };
    r.onerror = () => reject(new Error('فشل قراءة الملف الصوتي.'));
    r.readAsDataURL(blob);
  });
}

export async function createAudioRecorder() {
  if (!hasAudioRecorder()) throw new Error('المتصفح مش بيدعم تسجيل الصوت هنا.');
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mime = pickAudioMime();
  const mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
  const chunks = [];
  const startedAt = Date.now();
  mr.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };

  const cleanup = () => {
    try { stream.getTracks().forEach(t => t.stop()); } catch { /* ignore */ }
  };

  mr.start(250);

  return {
    stop() {
      return new Promise((resolve, reject) => {
        mr.onstop = async () => {
          cleanup();
          try {
            const type = (mr.mimeType || mime || 'audio/webm').split(';')[0];
            const blob = new Blob(chunks, { type });
            const data = await blobToBase64(blob);
            resolve({ data, mimeType: type, durationMs: Date.now() - startedAt });
          } catch (err) {
            reject(err);
          }
        };
        mr.onerror = () => { cleanup(); reject(new Error('حصلت مشكلة أثناء تسجيل الصوت.')); };
        try { mr.stop(); } catch (err) { cleanup(); reject(err); }
      });
    },
    cancel() {
      try { mr.onstop = null; mr.stop(); } catch { /* ignore */ }
      cleanup();
    },
  };
}
