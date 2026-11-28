// Chat with the Gemini mentor. Used beside the book (mode "page") and full-screen (mode "chat").
// Includes token-saving Live Voice mode (on-device SpeechRecognition + TTS) and Voice Recording.
import { useEffect, useRef, useState } from 'preact/hooks';
import { chat, aiStatus } from './api.js';
import { mdToHtml } from '../lib/md.js';
import { Icon } from '../lib/ui.jsx';
import { insertIntoNote } from '../editor/NoteEditor.jsx';
import {
  createAudioRecorder, createSpeechSession, formatDuration,
  hasAudioRecorder, hasSpeechRecognition, speakText, stopSpeaking,
} from './voice.js';

const load = k => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch { return []; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v.slice(-40))); } catch { /* ignore */ } };

export function useAiStatus() {
  const [st, setSt] = useState(null);
  useEffect(() => { aiStatus().then(setSt); }, []);
  return st;
}

export function NoKey() {
  return <div class="ai-empty"><span class="ai-orb" /><b>المرشد لسه نايم</b><p class="muted">حط مفتاح Gemini من ⚙️ الإعدادات، وهيصحى ويبقى جنبك في كل صفحة.</p></div>;
}

export function Chat({ mode = 'chat', persistKey, getContext, suggestions = [], intro, canAddToNotes }) {
  const [msgs, setMsgs] = useState(() => load(persistKey));
  const [input, setInput] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(null);
  const [live, setLive] = useState(false);
  const [livePhase, setLivePhase] = useState('idle'); // idle | listening | thinking | speaking
  const [liveTranscript, setLiveTranscript] = useState('');
  const [recState, setRecState] = useState(null); // null | { kind: 'stt' | 'audio', ms: number }
  const [speakingIdx, setSpeakingIdx] = useState(null);

  const list = useRef(), abort = useRef(null);
  const speechRef = useRef(null), recorderRef = useRef(null), recTimerRef = useRef(0);
  const silenceTimer = useRef(0), liveBuf = useRef('');
  const liveActiveRef = useRef(false), msgsRef = useRef(msgs);
  msgsRef.current = msgs;

  const st = useAiStatus();
  const canStt = hasSpeechRecognition();
  const canRec = hasAudioRecorder();

  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' }); }, [msgs, busy, live]);

  useEffect(() => () => {
    abort.current?.abort();
    speechRef.current?.abort();
    recorderRef.current?.cancel();
    clearInterval(recTimerRef.current);
    clearTimeout(silenceTimer.current);
    stopSpeaking();
  }, []);

  async function send(text, { audio = null, voice = false, onReply = null } = {}) {
    const clean = (text ?? input).trim();
    if ((!clean && !audio) || busy) return;
    setErr(null);
    if (!audio && !voice) setInput('');
    const displayUser = audio ? `🎤 رسالة صوتية (${formatDuration(audio.durationMs)})` : clean;
    const nextStored = [...msgsRef.current, { role: 'user', text: displayUser }];
    // Only attach audio to the outgoing payload for this single turn (never persisted in history)
    const apiMsgs = (voice ? msgsRef.current.slice(-5) : msgsRef.current.slice(-11)).concat([
      audio ? { role: 'user', text: clean || 'اسمع الرسالة الصوتية دي ورد عليها.', audio: { data: audio.data, mimeType: audio.mimeType } }
            : { role: 'user', text: clean },
    ]);
    setMsgs([...nextStored, { role: 'model', text: '' }]);
    setBusy(true);
    abort.current = new AbortController();
    let reply = '';
    try {
      const ctx = { ...(getContext?.() || {}), ...(voice ? { voice: true } : {}) };
      reply = await chat({
        mode,
        messages: apiMsgs,
        context: ctx,
        signal: abort.current.signal,
        onText: (_, full) => setMsgs([...nextStored, { role: 'model', text: full }]),
      });
    } catch (e) {
      if (e.name !== 'AbortError') { setErr(e.message); setMsgs(nextStored); }
    }
    setBusy(false);
    setMsgs(m => { store(persistKey, m.filter(x => x.text)); return m; });
    if (reply) onReply?.(reply);
  }

  function stopLiveSession() {
    liveActiveRef.current = false;
    setLive(false);
    setLivePhase('idle');
    setLiveTranscript('');
    liveBuf.current = '';
    clearTimeout(silenceTimer.current);
    speechRef.current?.abort();
    speechRef.current = null;
    stopSpeaking();
  }

  function startListeningTurn() {
    if (!liveActiveRef.current) return;
    clearTimeout(silenceTimer.current);
    liveBuf.current = '';
    setLiveTranscript('');
    setLivePhase('listening');
    speechRef.current?.abort();
    const s = createSpeechSession({
      lang: 'ar-EG',
      continuous: true,
      onInterim: t => {
        if (!liveActiveRef.current) return;
        setLiveTranscript((liveBuf.current + ' ' + t).trim());
        clearTimeout(silenceTimer.current);
      },
      onFinal: t => {
        if (!liveActiveRef.current) return;
        liveBuf.current = (liveBuf.current + ' ' + t).trim();
        setLiveTranscript(liveBuf.current);
        clearTimeout(silenceTimer.current);
        silenceTimer.current = setTimeout(() => flushLiveSpeech(), 1300);
      },
      onEnd: () => {
        if (liveActiveRef.current && !busy && livePhase === 'listening') {
          if (liveBuf.current.trim()) flushLiveSpeech();
          else setTimeout(() => startListeningTurn(), 250);
        }
      },
      onError: msg => {
        setErr(msg);
        stopLiveSession();
      },
    });
    if (!s) {
      setErr('المتصفح مش بيدعم المايك اللايف — استخدم زرار الريكورد.');
      stopLiveSession();
      return;
    }
    speechRef.current = s;
  }

  function flushLiveSpeech() {
    clearTimeout(silenceTimer.current);
    const spoken = liveBuf.current.trim();
    if (!spoken || !liveActiveRef.current) return;
    liveBuf.current = '';
    setLiveTranscript('');
    speechRef.current?.stop();
    speechRef.current = null;
    setLivePhase('thinking');
    send(spoken, {
      voice: true,
      onReply: reply => {
        if (!liveActiveRef.current) return;
        setLivePhase('speaking');
        speakText(reply, {
          onEnd: () => {
            if (liveActiveRef.current) startListeningTurn();
          },
        });
      },
    });
  }

  function toggleLive() {
    if (live) { stopLiveSession(); return; }
    if (recState) stopRecord(false);
    setErr(null);
    liveActiveRef.current = true;
    setLive(true);
    startListeningTurn();
  }

  function interruptLiveSpeaking() {
    stopSpeaking();
    if (liveActiveRef.current) startListeningTurn();
  }

  async function startRecord() {
    if (busy || live) return;
    setErr(null);
    if (canAudioRecorder) {
      // Prefer direct audio clip when user taps record, or STT if audio recorder unavailable
    }
    if (hasAudioRecorder()) {
      try {
        const rec = await createAudioRecorder();
        recorderRef.current = rec;
        setRecState({ kind: 'audio', ms: 0 });
        recTimerRef.current = setInterval(() => {
          setRecState(r => (r ? { ...r, ms: r.ms + 250 } : null));
        }, 250);
        return;
      } catch (e) {
        if (!canStt) { setErr(e.message || 'تعذر تشغيل المايك.'); return; }
      }
    }
    if (canStt) {
      setRecState({ kind: 'stt', ms: 0 });
      const base = input ? input.trim() + ' ' : '';
      let finals = '';
      speechRef.current = createSpeechSession({
        lang: 'ar-EG',
        continuous: true,
        onInterim: t => setInput((base + finals + ' ' + t).trim()),
        onFinal: t => { finals = (finals + ' ' + t).trim(); setInput((base + finals).trim()); },
        onEnd: () => setRecState(null),
        onError: msg => { setErr(msg); setRecState(null); },
      });
    }
  }

  async function stopRecord(shouldSend = true) {
    clearInterval(recTimerRef.current);
    if (recState?.kind === 'stt') {
      speechRef.current?.stop();
      speechRef.current = null;
      setRecState(null);
      return;
    }
    const rec = recorderRef.current;
    recorderRef.current = null;
    setRecState(null);
    if (!rec) return;
    if (!shouldSend) { rec.cancel(); return; }
    try {
      const audio = await rec.stop();
      if (audio.durationMs < 500) return;
      await send('', { audio, voice: true });
    } catch (e) {
      setErr(e.message || 'فشل إرسال الريكورد.');
    }
  }

  function toggleSpeakMsg(idx, text) {
    if (speakingIdx === idx) {
      stopSpeaking();
      setSpeakingIdx(null);
      return;
    }
    setSpeakingIdx(idx);
    speakText(text, { onEnd: () => setSpeakingIdx(null) });
  }

  if (st && !st.configured) return <NoKey />;
  return (
    <div class="chat">
      <div class="chat-top">
        <button
          type="button"
          class={'btn sm ' + (live ? 'seal' : 'ghost')}
          onClick={toggleLive}
          disabled={!canStt && !live}
          title={canStt ? 'محادثة صوتية لايف موفّرة للتوكنز (تتكلم والمرشد يرد بالصوت)' : 'المتصفح مش بيدعم التعرف الصوتي المباشر — استخدم زرار الريكورد'}
        >
          <Icon name="live" size={14} />
          <span>{live ? 'لايف شغال' : 'وضع لايف'}</span>
        </button>
        <span class="chip chat-eco" title="الكلام بيتحوّل لنص على جهازك قبل الإرسال لتوفير التوكنز">⚡ موفّر للتوكنز</span>
        <span class="spacer" />
        {msgs.length > 0 && !busy && (
          <button type="button" class="btn ghost sm" onClick={() => { stopSpeaking(); setMsgs([]); store(persistKey, []); }}>محادثة جديدة</button>
        )}
      </div>

      {live && (
        <div class={'live-panel ' + livePhase}>
          <div class="live-orb-wrap">
            <span class={'ai-orb live-orb ' + livePhase} />
            <div class="live-meta">
              <b>
                {livePhase === 'listening' && 'سامعك… اتكلم براحتك'}
                {livePhase === 'thinking' && 'المرشد بيفكر…'}
                {livePhase === 'speaking' && 'المرشد بيرد بالصوت…'}
              </b>
              <small class="muted" dir="auto">{liveTranscript || 'لما تسكت ثانية هيبعت لوحده'}</small>
            </div>
          </div>
          <div class="live-actions">
            {livePhase === 'listening' && liveTranscript && (
              <button type="button" class="btn sm" onClick={flushLiveSpeech}>ابعت فوراً</button>
            )}
            {livePhase === 'speaking' && (
              <button type="button" class="btn sm" onClick={interruptLiveSpeaking}>قاطع</button>
            )}
            <button type="button" class="btn ghost sm" onClick={stopLiveSession}>إيقاف</button>
          </div>
        </div>
      )}

      <div class="chat-list" ref={list}>
        {!msgs.length && !live && (
          <div class="chat-intro">
            <span class="ai-orb" />
            <p class="muted">{intro}</p>
            {suggestions.length > 0 && <div class="sugs">{suggestions.map(s => <button key={s} class="chip sug" onClick={() => send(s)}>{s}</button>)}</div>}
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} class={'msg ' + m.role}>
            {m.role === 'model'
              ? <>
                  <div class="bubble" dangerouslySetInnerHTML={{ __html: mdToHtml(m.text) || '<span class="dots"><i></i><i></i><i></i></span>' }} />
                  {m.text && !busy && (
                    <div class="msg-foot">
                      <button type="button" class={'btn ghost sm msg-act' + (speakingIdx === i ? ' on' : '')} onClick={() => toggleSpeakMsg(i, m.text)} title={speakingIdx === i ? 'وقف القراءة' : 'اسمع الرد'}>
                        <Icon name="volume" size={13} />
                        <span>{speakingIdx === i ? 'إيقاف' : 'اسمع'}</span>
                      </button>
                      {canAddToNotes && (
                        <button type="button" class="btn ghost sm msg-act" onClick={() => insertIntoNote(`\n> 🤖 ${m.text.replace(/\n/g, '\n> ')}\n`)}>
                          <Icon name="notes" size={13} />
                          <span>ضيف للنوتس</span>
                        </button>
                      )}
                    </div>
                  )}
                </>
              : <div class="bubble" dir="auto">{m.text}</div>}
          </div>
        ))}
        {err && <p class="chat-err">{err}</p>}
      </div>

      {recState ? (
        <div class="rec-bar">
          <span class="rec-dot" />
          <span class="rec-lbl">
            {recState.kind === 'audio' ? `بيسجّل ريكورد… ${formatDuration(recState.ms)}` : 'بيسمع كلامك…'}
          </span>
          <span class="spacer" />
          <button type="button" class="btn ghost sm" onClick={() => stopRecord(false)}>إلغاء</button>
          <button type="button" class="btn seal sm" onClick={() => stopRecord(true)}>
            <Icon name="send" size={14} />
            <span>{recState.kind === 'audio' ? 'ابعت الريكورد' : 'تم'}</span>
          </button>
        </div>
      ) : (
        <form class="chat-in" onSubmit={e => { e.preventDefault(); send(); }}>
          <textarea
            rows={1}
            value={input}
            dir="auto"
            placeholder="اسأل المرشد… أو سجّل صوت"
            onInput={e => {
              setInput(e.currentTarget.value);
              e.currentTarget.style.height = 'auto';
              e.currentTarget.style.height = Math.min(140, e.currentTarget.scrollHeight) + 'px';
            }}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } }}
          />
          {(canRec || canStt) && !busy && (
            <button type="button" class="btn ghost icon" onClick={startRecord} title="سجّل ريكورد صوتي" aria-label="تسجيل صوت">
              <Icon name="mic" size={17} />
            </button>
          )}
          {busy
            ? <button type="button" class="btn icon" onClick={() => abort.current?.abort()} aria-label="وقف"><Icon name="close" /></button>
            : <button class="btn seal icon" aria-label="ابعت" disabled={!input.trim()}><Icon name="send" /></button>}
        </form>
      )}
    </div>
  );
}
