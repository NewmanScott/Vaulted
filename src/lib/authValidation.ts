export const AUTH_ERRORS = {
  loginInvalid: "Invalid username or password",
  fieldsRequired: "Username and password are required",
  usernameInvalid: "Username must be 3–24 letters, numbers, or underscores",
  passwordTooShort: "Password must be at least 6 characters",
  usernameTaken: "Username already taken",
  generic: "Something went wrong. Please try again.",
} as const;

export function normalizeUsername(raw: string): string | null {
  const username = raw.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,24}$/.test(username)) return null;
  return username;
}

export function validateLoginInput(username: string, password: string): string | null {
  const trimmed = username.trim();
  if (!trimmed || !password) return AUTH_ERRORS.fieldsRequired;
  if (!normalizeUsername(trimmed)) return AUTH_ERRORS.loginInvalid;
  return null;
}

export function validateRegisterInput(username: string, password: string): string | null {
  const trimmed = username.trim();
  if (!trimmed || !password) return AUTH_ERRORS.fieldsRequired;
  if (!normalizeUsername(trimmed)) return AUTH_ERRORS.usernameInvalid;
  if (password.length < 6) return AUTH_ERRORS.passwordTooShort;
  return null;
}
