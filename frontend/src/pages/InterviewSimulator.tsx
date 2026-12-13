import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import CameraPreview from '../components/CameraPreview';
import { api } from '../services/api';
import {
  COMPETENCY_LABELS,
  type AnswerScore,
  type Job,
  type Question,
} from '@interviewflow/shared';

// Minimal typing for the Web Speech API (not in default DOM lib).
type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: any) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function getSpeechRecognition(): SpeechRecognitionLike | null {
  const w = window as any;
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) return null;
  return new Ctor() as SpeechRecognitionLike;
}

export default function InterviewSimulator() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [job, setJob] = useState<Job | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [scores, setScores] = useState<AnswerScore[]>([]);
  const [answer, setAnswer] = useState('');
  const [loading, setLoading] = useState(true);
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [started, setStarted] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'speaking' | 'listening' | 'scoring'>('idle');
  const [liveCaption, setLiveCaption] = useState('');
  const [showText, setShowText] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const finalRef = useRef('');
  const listeningRef = useRef(false);

  const speechSupported =
    typeof window !== 'undefined' &&
    !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

  // Pick the most natural-sounding English voice the browser offers.
  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const pick = () => {
      const voices = synth.getVoices();
      if (!voices.length) return;
      const byName = (frag: string) =>
        voices.find((v) => v.name.toLowerCase().includes(frag));
      voiceRef.current =
        byName('google us english') ||
        byName('samantha') ||
        byName('google uk english female') ||
        voices.find((v) => v.lang === 'en-US' && !/compact/i.test(v.name)) ||
        voices.find((v) => v.lang.startsWith('en')) ||
        voices[0] ||
        null;
    };
    pick();
    synth.addEventListener('voiceschanged', pick);
    return () => synth.removeEventListener('voiceschanged', pick);
  }, []);

  function speak(text: string, onEnd?: () => void) {
    const synth = window.speechSynthesis;
    if (!synth) {
      onEnd?.();
      return;
    }
    synth.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    if (voiceRef.current) utter.voice = voiceRef.current;
    utter.lang = voiceRef.current?.lang || 'en-US';
    utter.rate = 0.95;
    utter.pitch = 1;
    utter.volume = 1;
    if (onEnd) {
      utter.onend = onEnd;
      utter.onerror = onEnd;
    }
    synth.speak(utter);
  }

  const currentIndex = scores.length; // answered count = next unanswered index
  const current = questions[currentIndex];
  const done = questions.length > 0 && currentIndex >= questions.length;
  const progress = useMemo(
    () => (questions.length ? Math.round((currentIndex / questions.length) * 100) : 0),
    [currentIndex, questions.length],
  );

  useEffect(() => {
    if (!id) return;
    api
      .getSession(id)
      .then((r) => {
        if (r.session.status === 'completed') {
          navigate(`/sessions/${id}/report`, { replace: true });
          return;
        }
        setJob(r.session.job);
        setQuestions(r.questions);
        setScores(r.scores.sort((a, b) => a.created_at.localeCompare(b.created_at)));
      })
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, [id, navigate]);

  function stopRecognition() {
    listeningRef.current = false;
    try {
      recognitionRef.current?.stop();
    } catch {
      /* ignore */
    }
  }

  // Start the mic and keep capturing the candidate's spoken answer.
  function startListening() {
    if (listeningRef.current) return; // already listening — avoid double start
    if (!speechSupported) {
      setPhase('idle');
      setShowText(true);
      setError('Voice input isn\'t supported in this browser — tap "Show text" to type your answer.');
      return;
    }
    const rec = getSpeechRecognition();
    if (!rec) {
      setPhase('idle');
      return;
    }
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-US';
    rec.onresult = (e: any) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalRef.current += r[0].transcript + ' ';
        else interim += r[0].transcript;
      }
      setLiveCaption((finalRef.current + interim).trim());
    };
    rec.onend = () => {
      // Chrome stops after silence; keep listening until the user taps Done.
      if (listeningRef.current) {
        try {
          rec.start();
        } catch {
          /* ignore */
        }
      }
    };
    recognitionRef.current = rec;
    listeningRef.current = true;
    window.speechSynthesis?.cancel();
    try {
      rec.start();
    } catch {
      /* already running */
    }
    setPhase('listening');
  }

  // Speak the question, then hand the turn over to the candidate (mic on).
  function beginTurn(text: string) {
    setError(null);
    setLiveCaption('');
    finalRef.current = '';
    if (speakerOn && window.speechSynthesis) {
      setPhase('speaking');
      speak(text, () => startListening());
    } else {
      startListening();
    }
  }

  function repeat() {
    if (!current) return;
    stopRecognition();
    beginTurn(current.text);
  }

  // Drive the conversation: when started (and on each new question), run the turn.
  useEffect(() => {
    if (!started || !current || done) return;
    let cancelled = false;
    setAnswer('');
    const t = setTimeout(() => {
      if (!cancelled) beginTurn(current.text);
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(t);
      window.speechSynthesis?.cancel();
      stopRecognition();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, current?.id, done]);

  // The candidate finished speaking → submit and advance to the next question.
  async function finishTurn() {
    if (!id || !current) return;
    stopRecognition();
    const spoken = finalRef.current.trim() || answer.trim();
    if (!spoken) {
      setError("I didn't catch an answer — please speak, then tap Done.");
      startListening();
      return;
    }
    setPhase('scoring');
    setError(null);
    try {
      const { score } = await api.submitAnswer(id, current.id, spoken);
      setScores((prev) => [...prev, score]);
      setAnswer('');
      setLiveCaption('');
      finalRef.current = '';
    } catch (e) {
      setError((e as Error).message);
      startListening();
    }
  }

  async function finish() {
    if (!id) return;
    stopRecognition();
    window.speechSynthesis?.cancel();
    setFinishing(true);
    setError(null);
    try {
      await api.completeSession(id);
      navigate(`/sessions/${id}/report`);
    } catch (e) {
      setError((e as Error).message);
      setFinishing(false);
    }
  }

  if (loading) return <p className="text-slate-400">Loading interview…</p>;

  const statusText =
    phase === 'speaking'
      ? '🗣️ Interviewer is speaking…'
      : phase === 'listening'
        ? '🎙️ Listening — answer out loud'
        : phase === 'scoring'
          ? '⏳ Scoring your answer…'
          : '';
  const isLast = currentIndex + 1 >= questions.length;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {/* Header: role, progress, interviewer-voice toggle */}
      <div>
        <div className="mb-1 flex items-center justify-between text-sm text-slate-400">
          <span>{job?.title}</span>
          <div className="flex items-center gap-3">
            <span>
              {Math.min(currentIndex + (done ? 0 : 1), questions.length)} / {questions.length}
            </span>
            <button
              type="button"
              onClick={() => setSpeakerOn((v) => !v)}
              title={speakerOn ? 'Interviewer voice on' : 'Interviewer voice off'}
              aria-label="Toggle interviewer voice"
              className="rounded px-1 hover:text-white"
            >
              {speakerOn ? '🔊' : '🔇'}
            </button>
          </div>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
          <div className="h-full bg-brand-600 transition-all" style={{ width: `${progress}%` }} />
        </div>
      </div>

      {error && <p className="rounded-lg bg-red-500/10 p-3 text-sm text-red-400">{error}</p>}

      {/* The video screen — the whole interview happens here, by voice */}
      <div className="relative">
        <CameraPreview />

        {started && !done && statusText && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
            <span
              className={`rounded-full px-4 py-1.5 text-sm font-medium shadow-lg ${
                phase === 'listening' ? 'bg-red-600/90 text-white' : 'bg-black/70 text-slate-100'
              }`}
            >
              {phase === 'listening' && (
                <span className="mr-2 inline-block h-2 w-2 animate-pulse rounded-full bg-white align-middle" />
              )}
              {statusText}
            </span>
          </div>
        )}

        {!started && !done && (
          <div className="absolute inset-0 grid place-items-center rounded-2xl bg-black/55">
            <div className="text-center">
              <button className="btn-primary text-base" onClick={() => setStarted(true)}>
                ▶ Start interview
              </button>
              <p className="mt-3 text-xs text-slate-300">
                The interviewer will speak each question. Answer out loud, then tap “Done”.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Minimal controls — voice first */}
      {started && !done && (
        <div className="flex flex-col items-center gap-3">
          {phase === 'listening' && liveCaption && (
            <p className="max-w-xl text-center text-sm italic text-slate-400">“{liveCaption}”</p>
          )}
          <div className="flex w-full max-w-md flex-col gap-2 sm:flex-row">
            {phase === 'speaking' ? (
              <button
                className="btn-primary flex-1"
                onClick={() => {
                  window.speechSynthesis?.cancel();
                  startListening();
                }}
              >
                Skip to my answer
              </button>
            ) : (
              <button
                className="btn-primary flex-1"
                onClick={() => void finishTurn()}
                disabled={phase === 'scoring'}
              >
                {phase === 'scoring' ? 'Scoring…' : isLast ? 'Done — finish ▸' : 'Done — next question ▸'}
              </button>
            )}
            <button className="btn-ghost" type="button" onClick={repeat} disabled={phase === 'scoring'}>
              🔁 Repeat
            </button>
          </div>
          <button
            className="text-xs text-slate-500 underline hover:text-slate-300"
            type="button"
            onClick={() => setShowText((v) => !v)}
          >
            {showText ? 'Hide text' : 'Show text'}
          </button>
        </div>
      )}

      {/* Optional text view (hidden by default) */}
      {started && showText && !done && current && (
        <div className="card space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-100">
            Interviewer · {COMPETENCY_LABELS[current.focus]}
          </p>
          <p className="text-base font-medium text-white">
            Q{currentIndex + 1}. {current.text}
          </p>
          <textarea
            className="input min-h-[100px]"
            placeholder="Or type your answer…"
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
          />
        </div>
      )}

      {done && (
        <div className="card space-y-3 text-center">
          <h2 className="text-lg font-semibold">All questions answered 🎉</h2>
          <button className="btn-primary w-full" onClick={() => void finish()} disabled={finishing}>
            {finishing ? 'Building report…' : 'Finish & see report'}
          </button>
        </div>
      )}
    </div>
  );
}
