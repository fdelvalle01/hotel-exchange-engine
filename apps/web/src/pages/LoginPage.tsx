import { useState } from 'react';

interface Props {
  onLogin: (username: string) => void;
}

export function LoginPage({ onLogin }: Props) {
  const [input, setInput] = useState('');
  const [error, setError] = useState('');

  function handleSubmit() {
    const name = input.trim();
    if (!name) { setError('Enter a username'); return; }
    if (name.length < 2) { setError('At least 2 characters'); return; }
    if (name.length > 24) { setError('Max 24 characters'); return; }
    if (!/^[a-zA-Z0-9_]+$/.test(name)) { setError('Only letters, numbers and _'); return; }
    onLogin(name);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter') handleSubmit();
  }

  return (
    <div className="login-screen">
      <div className="retro-window">
        <div className="retro-window-header">
          <span className="retro-window-title">Hotel Exchange Login</span>
          <span className="retro-window-close" aria-hidden="true">×</span>
        </div>
        <div className="retro-window-body">
          <div className="retro-hotel-logo">
            <h1>Hotel Exchange</h1>
            <p className="retro-subtitle">Virtual Trading Hotel</p>
            <span className="retro-managers-badge">0 managers online</span>
          </div>

          <div className="retro-form">
            <div className="retro-field">
              <label htmlFor="username">Username</label>
              <input
                id="username"
                type="text"
                value={input}
                onChange={e => { setInput(e.target.value); setError(''); }}
                onKeyDown={handleKeyDown}
                placeholder="e.g. trader"
                autoFocus
                maxLength={24}
              />
              <div className="retro-suggestions">
                <span>Try:</span>
                {['trader', 'broker'].map(name => (
                  <button
                    key={name}
                    className="btn-retro-suggestion"
                    type="button"
                    onClick={() => { setInput(name); setError(''); }}
                  >
                    {name}
                  </button>
                ))}
              </div>
              {error && <p className="retro-login-error">{error}</p>}
            </div>

            <div className="retro-field">
              <label>Password</label>
              <div className="retro-password-dots" aria-hidden="true">••••••••</div>
            </div>

            <button className="retro-enter-btn" type="button" onClick={handleSubmit}>
              Enter Lobby
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
