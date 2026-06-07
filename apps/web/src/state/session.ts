const SESSION_KEY = 'hotel_username';

export function saveUsername(username: string): void {
  localStorage.setItem(SESSION_KEY, username);
}

export function loadUsername(): string {
  return localStorage.getItem(SESSION_KEY) ?? '';
}

export function clearUsername(): void {
  localStorage.removeItem(SESSION_KEY);
}
