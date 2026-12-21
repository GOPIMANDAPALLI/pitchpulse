import { FormEvent, useRef, useState } from 'react';
import { api, ApiError } from '../api';
import type { AskResponse } from '../types';

interface AskPanelProps {
  matchId: string;
  onJumpToOver?: (over: number) => void;
}

const SHORTCUTS = ["Who's the top scorer?", 'What happened last over?', 'Current run rate?'];

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstance) | null {
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition || w.webkitSpeechRecognition || null) as
    | (new () => SpeechRecognitionInstance)
    | null;
}

export function AskPanel({ matchId, onJumpToOver }: AskPanelProps) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AskResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const speechSupported = typeof window !== 'undefined' && getSpeechRecognitionCtor() !== null;

  async function submitQuestion(q: string) {
    const trimmed = q.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.askMatch(matchId, trimmed);
      setResult(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to query match data');
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    void submitQuestion(question);
  }

  function startVoice() {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setQuestion(transcript);
        void submitQuestion(transcript);
      }
    };
    rec.onerror = () => {
      setRecording(false);
      setError('Voice capture failed. Please type your question.');
    };
    rec.onend = () => setRecording(false);
    recognitionRef.current = rec;
    setRecording(true);
    rec.start();
  }

  function stopVoice() {
    recognitionRef.current?.stop();
    setRecording(false);
  }

  return (
    <section className="card" aria-label="Ask the Match">
      <div className="card-title-row">
        <h2 className="card-title">Ask the Match</h2>
        <span className="muted-text">Grounded in live match data</span>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.65rem' }}>
        {SHORTCUTS.map((s) => (
          <button
            key={s}
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setQuestion(s);
              void submitQuestion(s);
            }}
          >
            {s}
          </button>
        ))}
      </div>

      <form onSubmit={handleFormSubmit} style={{ display: 'flex', gap: '0.5rem' }}>
        <label htmlFor="ask-input" className="sr-only">
          Ask a question about the match
        </label>
        <input
          id="ask-input"
          className="input"
          type="text"
          placeholder="Ask about score, top scorer, wickets, run rate..."
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
        {speechSupported ? (
          <button
            type="button"
            className="btn"
            onClick={recording ? stopVoice : startVoice}
            aria-label={recording ? 'Stop voice input' : 'Start voice input'}
          >
            {recording ? 'Stop' : 'Mic'}
          </button>
        ) : null}
        <button type="submit" className="btn btn-primary" disabled={loading}>
          {loading ? '...' : 'Ask'}
        </button>
      </form>

      {recording ? (
        <p className="muted-text" role="status" style={{ marginTop: '0.45rem', color: 'var(--accent-blue)' }}>
          Listening... speak your match question.
        </p>
      ) : null}

      {error ? (
        <div className="error-banner" role="alert" style={{ marginTop: '0.6rem' }}>
          {error}
        </div>
      ) : null}

      {result ? (
        <div
          style={{
            marginTop: '0.75rem',
            padding: '0.75rem',
            borderRadius: '10px',
            background: 'rgba(8, 11, 16, 0.7)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <p style={{ margin: 0, fontSize: '0.9rem', lineHeight: 1.45 }}>{result.answer}</p>
          {result.evidence?.over && onJumpToOver ? (
            <button
              type="button"
              className="btn btn-sm"
              style={{ marginTop: '0.5rem' }}
              onClick={() => onJumpToOver(result.evidence!.over!)}
            >
              Inspect Over {result.evidence.over}
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
