import { useState } from 'react';
import { loadUsername, saveUsername, clearUsername } from './state/session';
import { LoginPage } from './pages/LoginPage';
import { LobbyPage } from './pages/LobbyPage';
import { RoomPage } from './pages/RoomPage';

type AppPage = 'login' | 'lobby' | 'room';

export function App() {
  const [page, setPage] = useState<AppPage>(() => {
    const saved = loadUsername();
    return saved ? 'lobby' : 'login';
  });
  const [username, setUsername] = useState<string>(() => loadUsername());

  function handleLogin(name: string) {
    saveUsername(name);
    setUsername(name);
    setPage('lobby');
  }

  function handleLogout() {
    clearUsername();
    setUsername('');
    setPage('login');
  }

  function handleEnterRoom() {
    setPage('room');
  }

  function handleLeaveRoom() {
    setPage('lobby');
  }

  return (
    <>
      {page === 'login' && <LoginPage onLogin={handleLogin} />}
      {page === 'lobby' && <LobbyPage username={username} onEnterRoom={handleEnterRoom} onLogout={handleLogout} />}
      {page === 'room' && <RoomPage username={username} onLeave={handleLeaveRoom} />}
    </>
  );
}
