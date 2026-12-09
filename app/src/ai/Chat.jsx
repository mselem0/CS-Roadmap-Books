// Chat with the Gemini mentor. Used beside the book (mode "page") and full-screen (mode "chat").
// Includes token-saving Live Voice mode (on-device SpeechRecognition + TTS) and Voice Recording.
import { useEffect, useRef, useState } from 'preact/hooks';
import { chat, aiStatus } from './api.js';
import { HINT_LEVELS, hintContext, hintRequestText, nextHintLevel } from './hint.js';
import './hint.css';
import { mdToHtml } from '../lib/md.js';
import { Icon } from '../lib/ui.jsx';
import { Button, Badge, EmptyState, Bx, Sheet } from '../ui/components.jsx';
import { IconButton } from '../ui/extra.jsx';
import { getState } from '../sync/store.js';
const insertIntoNote = text => import('../editor/NoteEditor.jsx').then(m => m.insertIntoNote(text));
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
  return <div class="ai-empty"><EmptyState icon="mentor" title="المرشد لسه نايم" text="حط مفتاح Gemini من الإعدادات، وهيصحى ويبقى جنبك في كل صفحة." /></div>;
}

const usedKey = k => 'rehlti-hint-used-' + k;
const loadUsed = k => { try { return Math.min(5, Math.max(0, parseInt(localStorage.getItem(usedKey(k)) || '0', 10) || 0)); } catch { return 0; } };

/** Compact 5-step ladder. Only the next level is enabled; level 4 needs pasted code; level 5 opens a confirm sheet. */
function HintLadder({ problem, used, busy, code, setCode, onAsk }) {
  const next = nextHintLevel(used), cur = next && HINT_LEVELS[next - 1];
  const [confirm, setConfirm] = useState(false);
  const saved = problem?.src === 'lc' ? getState().code?.solutions?.[problem.id]?.text : null; // Code Studio solution for this problem
  const savedCode = saved ? (saved.cpp?.trim() ? saved.cpp : saved.python?.trim() ? saved.python : '') : '';
  const state = n => (n <= used ? 'done' : n === next ? 'next' : 'locked');
  const ask = n => { if (n === 5) setConfirm(true); else onAsk(n); };
  return (
    <div class="hint-bar">
      <div class="hint-head"><b>سلّم التلميحات</b>{problem.name && <span class="muted"> — <Bx t={problem.name} /></span>}</div>
      <div class="hint-steps" role="group" aria-label="سلّم التلميحات">
        {HINT_LEVELS.map(l => {
          const st = state(l.level), off = st === 'locked' || busy;
          return (
            <button key={l.level} type="button" class={'hint-step ' + st + (l.level === 5 ? ' sol' : '')} aria-disabled={st !== 'next' || busy ? 'true' : undefined}
              aria-label={`المستوى ${l.level}: ${l.name}${st === 'done' ? '، تم استخدامه' : st === 'locked' ? '، مقفول لحد ما تستخدم اللي قبله' : ''}`}
              title={l.desc} onClick={() => { if (st === 'next' && !busy && !(l.needsCode && !code.trim())) ask(l.level); }} data-off={off || undefined}>
              <span class="n" aria-hidden="true">{st === 'done' ? '✓' : l.level}</span><span>{l.name}</span>
            </button>
          );
        })}
      </div>
      {cur?.needsCode && savedCode && code !== savedCode && <Button size="sm" variant="tinted" onClick={() => setCode(savedCode)}>استخدم كود المحرر</Button>}
      {cur?.needsCode && (
        <textarea class="hint-code" dir="ltr" rows={4} value={code} placeholder="الزق كودك هنا عشان المرشد يراجعه" aria-label="كودك للمراجعة" onInput={e => setCode(e.currentTarget.value)} />
      )}
      {cur && cur.level !== 5 && (
        <Button size="sm" variant="tinted" icon="spark" disabled={busy || (cur.needsCode && !code.trim())} onClick={() => ask(cur.level)}>
          {busy ? 'بيفكر…' : `اطلب تلميح: ${cur.name}`}
        </Button>
      )}
      {cur?.level === 5 && <Button size="sm" variant="tinted" tone="danger" disabled={busy} onClick={() => ask(5)}>{busy ? 'بيفكر…' : 'اعرض الحل'}</Button>}
      <Sheet open={confirm} onClose={() => setConfirm(false)} title="تشوف الحل الكامل؟" detents={['half']} variant="modal">
        <div class="hint-confirm">
          <p>الحل الكامل بيقلّل التعلم. جرّب التلميحات الأول، ولو شفته المحاولة هتتسجّل <b>«شوفت الحل»</b>.</p>
          <div class="hint-confirm-actions">
            <Button variant="plain" onClick={() => setConfirm(false)}>لا، هكمّل لوحدي</Button>
            <Button tone="danger" onClick={() => { setConfirm(false); onAsk(5, true); }}>أيوه، شوفت الحل</Button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}

/**
 * Props for the problem hint ladder: `problem` = { key, src, id, name, idea, url }; `onHintUsed(problemKey, level)` fires once a hint
 * reply arrives (level 1..5; 5 = full solution, "شوفت الحل"). The consumer maps the max level to solo/hint/solution.
 */
export function Chat({ mode = 'chat', persistKey, getContext, suggestions = [], intro, canAddToNotes, problem, onHintUsed }) {
  const [msgs, setMsgs] = useState(() => load(persistKey));
  const [input, setInput] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(null);
  const [live, setLive] = useState(false);
  const [livePhase, setLivePhase] = useState('idle'); // idle | listening | thinking | speaking
  const [liveTranscript, setLiveTranscript] = useState('');
  const [recState, setRecState] = useState(null); // null | { kind: 'stt' | 'audio', ms: number }
  const [speakingIdx, setSpeakingIdx] = useState(null);

  const [used, setUsed] = useState(() => (problem ? loadUsed(problem.key) : 0));
  const [code, setCode] = useState('');
  useEffect(() => { setUsed(problem ? loadUsed(problem.key) : 0); setCode(''); }, [problem?.key]);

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

  async function send(text, { audio = null, voice = false, onReply = null, hint = null, display = null } = {}) {
    const clean = (text ?? input).trim();
    if ((!clean && !audio) || busy) return;
    setErr(null);
    if (!audio && !voice) setInput('');
    const displayUser = display || (audio ? `🎤 رسالة صوتية (${formatDuration(audio.durationMs)})` : clean);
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
      const base = { ...(getContext?.() || {}), ...(voice ? { voice: true } : {}) };
      const prev = msgsRef.current.filter(m => m.role === 'model' && m.hint && m.text).map(m => m.text);
      const ctx = hint ? hintContext(base, { problem, level: hint.level, code, previousHints: prev, confirm: hint.confirm }) : base;
      reply = await chat({
        mode: hint ? 'hint' : mode,
        messages: apiMsgs,
        context: ctx,
        signal: abort.current.signal,
        onText: (_, full) => setMsgs([...nextStored, { role: 'model', text: full, ...(hint ? { hint: hint.level } : {}) }]),
      });
    } catch (e) {
      if (e.name !== 'AbortError') { setErr(e.message); setMsgs(nextStored); }
    }
    setBusy(false);
    setMsgs(m => { store(persistKey, m.filter(x => x.text)); return m; });
    if (reply) onReply?.(reply);
    if (reply && hint && problem) {
      try { localStorage.setItem(usedKey(problem.key), String(Math.max(loadUsed(problem.key), hint.level))); } catch { /* ignore */ }
      setUsed(u => Math.max(u, hint.level));
      onHintUsed?.(problem.key, hint.level);
    }
  }

  function askHint(level, confirm = false) {
    if (busy || !problem || level !== nextHintLevel(used)) return;
    send(hintRequestText(level, problem.name), { hint: { level, confirm }, display: `${HINT_LEVELS[level - 1].name === 'الحل' ? 'شوفت الحل' : 'تلميح: ' + HINT_LEVELS[level - 1].name}` });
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
        <Button size="sm" variant={live ? 'filled' : 'tinted'} icon="live" onClick={toggleLive} disabled={!canStt && !live}
          title={canStt ? 'محادثة صوتية لايف موفّرة للتوكنز (تتكلم والمرشد يرد بالصوت)' : 'المتصفح مش بيدعم التعرف الصوتي المباشر — استخدم زرار الريكورد'}>
          {live ? 'لايف شغال' : 'وضع لايف'}
        </Button>
        <span title="الكلام بيتحوّل لنص على جهازك قبل الإرسال لتوفير التوكنز"><Badge tone="green">موفّر للتوكنز</Badge></span>
        <span class="spacer" />
        {msgs.length > 0 && !busy && <Button size="sm" variant="plain" onClick={() => { stopSpeaking(); setMsgs([]); store(persistKey, []); }}>محادثة جديدة</Button>}
      </div>

      {problem && <HintLadder problem={problem} used={used} busy={busy} code={code} setCode={setCode} onAsk={askHint} />}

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
              <Button size="sm" variant="tinted" onClick={flushLiveSpeech}>ابعت فوراً</Button>
            )}
            {livePhase === 'speaking' && (
              <Button size="sm" variant="tinted" onClick={interruptLiveSpeaking}>قاطع</Button>
            )}
            <Button size="sm" variant="plain" onClick={stopLiveSession}>إيقاف</Button>
          </div>
        </div>
      )}

      <div class="chat-list" ref={list}>
        {!msgs.length && !live && (
          <div class="chat-intro">
            <EmptyState icon="mentor" title="اسأل المرشد" text={intro}
              action={suggestions.length > 0 && <div class="sugs">{suggestions.map(s => <button key={s} type="button" class="chip-btn sug" onClick={() => send(s)}>{s}</button>)}</div>} />
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} class={'msg ' + m.role}>
            {m.role === 'model'
              ? <>
                  {m.hint === 5 && <Badge tone="orange">شوفت الحل</Badge>}
                  <div class="bubble" dangerouslySetInnerHTML={{ __html: mdToHtml(m.text) || '<span class="dots"><i></i><i></i><i></i></span>' }} />
                  {m.text && !busy && (
                    <div class="msg-foot">
                      <Button size="sm" variant="plain" icon="volume" class={'msg-act' + (speakingIdx === i ? ' on' : '')} onClick={() => toggleSpeakMsg(i, m.text)} title={speakingIdx === i ? 'وقف القراءة' : 'اسمع الرد'}>{speakingIdx === i ? 'إيقاف' : 'اسمع'}</Button>
                      {canAddToNotes && (
                        <Button size="sm" variant="plain" icon="notes" class="msg-act" onClick={() => insertIntoNote(`\n> 🤖 ${m.text.replace(/\n/g, '\n> ')}\n`)}>ضيف للنوتس</Button>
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
          <Button size="sm" variant="plain" onClick={() => stopRecord(false)}>إلغاء</Button>
          <Button size="sm" icon="send" onClick={() => stopRecord(true)}>{recState.kind === 'audio' ? 'ابعت الريكورد' : 'تم'}</Button>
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
            <IconButton icon="mic" label="تسجيل صوت" title="سجّل ريكورد صوتي" onClick={startRecord} />
          )}
          {busy
            ? <IconButton icon="close" label="وقف" onClick={() => abort.current?.abort()} />
            : <button type="submit" class="icon-btn send-btn" aria-label="ابعت" disabled={!input.trim()}><Icon name="send" size={18} /></button>}
        </form>
      )}
    </div>
  );
}
