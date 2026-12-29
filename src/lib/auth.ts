import { readStored, store } from "./browserStorage";

const TOKEN_KEY = "vaulted_token";

export function getToken(): string | null {
  return readStored(TOKEN_KEY);
}

export function setToken(token: string) {
  store(TOKEN_KEY, token);
}

export function clearToken() {
  store(TOKEN_KEY, null);
}
