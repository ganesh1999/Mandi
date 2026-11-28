const KEY = "mandi_username";

export function getUsername(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(KEY);
}

export function setUsername(username: string) {
  localStorage.setItem(KEY, username.trim().toLowerCase());
}

export function clearUsername() {
  localStorage.removeItem(KEY);
}
