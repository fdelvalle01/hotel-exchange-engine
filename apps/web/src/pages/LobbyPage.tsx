interface Props {
  username: string;
  onEnterRoom: () => void;
  onLogout: () => void;
}

const ROOMS = [
  {
    id: 'exchange_lobby_01',
    name: 'Main Lobby',
    desc: 'The central hub of Hotel Exchange. Meet traders and explore.',
    size: '12 × 12',
    stripe: '#22a86c',
    enabled: true,
  },
  {
    id: 'trading_floor_01',
    name: 'Trading Floor',
    desc: 'High-volume exchange room. Buy and sell in real time.',
    size: '16 × 16',
    stripe: '#3b82c4',
    enabled: false,
  },
  {
    id: 'startup_01',
    name: 'Startup District',
    desc: 'Pitch your ideas and network with early-stage founders.',
    size: '8 × 8',
    stripe: '#e07b39',
    enabled: false,
  },
  {
    id: 'crypto_01',
    name: 'Crypto Plaza',
    desc: 'Dedicated space for digital asset discussion and trading.',
    size: '10 × 10',
    stripe: '#7b3bc4',
    enabled: false,
  },
  {
    id: 'santiago_01',
    name: 'Santiago Exchange',
    desc: 'Regional room for the Santiago financial community.',
    size: '12 × 12',
    stripe: '#c43b5a',
    enabled: false,
  },
] as const;

export function LobbyPage({ username, onEnterRoom, onLogout }: Props) {
  return (
    <div className="navigator-screen">
      <div className="navigator-window">
        <div className="navigator-header">
          <div style={{ flex: 1 }}>
            <div className="navigator-eyebrow">Hotel Navigator</div>
            <div className="navigator-title">Choose a room</div>
          </div>
          <span className="navigator-header-x" aria-hidden="true">×</span>
          <button className="navigator-logout-btn" type="button" onClick={onLogout}>
            ↩ Exit
          </button>
        </div>

        <div className="navigator-subheader">
          <span>Welcome, {username}</span>
          <button className="navigator-refresh-btn" type="button" disabled>↻ Refresh</button>
        </div>

        <div className="navigator-tabs">
          <button className="navigator-tab active" type="button">Public Rooms</button>
          <button className="navigator-tab" type="button" disabled>Staff Picks</button>
          <button className="navigator-tab" type="button" disabled>Events</button>
        </div>

        <div className="navigator-rooms-body">
          <div className="navigator-rooms-grid">
            {ROOMS.map(room => (
              <div
                key={room.id}
                className={`navigator-room-card ${room.enabled ? 'enabled' : 'disabled'}`}
              >
                <div className="navigator-room-stripe" style={{ background: room.stripe }} />
                <div className="navigator-room-content">
                  <div className="navigator-room-name">{room.name}</div>
                  <div className="navigator-room-desc">{room.desc}</div>
                  <div className="navigator-room-badges">
                    <span className="navigator-room-badge">{room.size} tiles</span>
                    <span className="navigator-room-badge">0 online</span>
                    {room.enabled
                      ? <span className="navigator-room-status-open">OPEN</span>
                      : <span className="navigator-room-status-soon">COMING SOON</span>
                    }
                  </div>
                </div>
                <div className="navigator-room-footer">
                  {room.enabled ? (
                    <button className="btn-navigator-enter" type="button" onClick={onEnterRoom}>
                      Enter
                    </button>
                  ) : (
                    <button className="btn-navigator-coming-soon" type="button" disabled>
                      Coming Soon
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="navigator-footer">
          Hotel Exchange Engine · Public Beta
        </div>
      </div>
    </div>
  );
}
