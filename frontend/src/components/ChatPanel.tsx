import { FormEvent, useState } from 'react';
import { api, ApiError } from '../api';
import type { ChatMsg, User } from '../types';

interface ChatPanelProps {
  matchId: string;
  messages: ChatMsg[];
  user: User | null;
  token: string | null;
  onOpenAuth: () => void;
}

export function ChatPanel({
  matchId,
  messages,
  user,
  token,
  onOpenAuth,
}: ChatPanelProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!token || !user) {
      onOpenAuth();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed) return;
    setSending(true);
    setErrorMsg(null);
    try {
      await api.postChat(matchId, trimmed, token);
      setText('');
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Unable to send chat message.');
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="card" aria-label="Realtime Fan Chat">
      <div className="card-title-row">
        <h2 className="card-title">Fan Chat</h2>
        <span className="muted-text">Moderated · 5 msgs / 10s</span>
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.45rem',
          maxHeight: '260px',
          overflowY: 'auto',
          marginBottom: '0.75rem',
        }}
      >
        {messages.length === 0 ? (
          <p className="muted-text" style={{ margin: 0 }}>
            No messages yet. Start the stadium buzz!
          </p>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              style={{
                padding: '0.45rem 0.65rem',
                borderRadius: '8px',
                background: 'rgba(8, 11, 16, 0.55)',
                fontSize: '0.85rem',
              }}
            >
              <strong style={{ color: 'var(--accent-blue)' }}>{m.user_name}: </strong>
              <span>{m.text}</span>
            </div>
          ))
        )}
      </div>

      {errorMsg ? (
        <div className="error-banner" role="alert" style={{ marginBottom: '0.6rem' }}>
          {errorMsg}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} style={{ display: 'flex', gap: '0.5rem' }}>
        <label htmlFor="chat-input" className="sr-only">
          Chat message
        </label>
        <input
          id="chat-input"
          className="input"
          type="text"
          maxLength={500}
          placeholder={user ? 'Say something to the crowd...' : 'Sign in to join fan chat'}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="btn btn-primary" disabled={sending}>
          {user ? (sending ? 'Sending' : 'Send') : 'Sign in'}
        </button>
      </form>
    </section>
  );
}
