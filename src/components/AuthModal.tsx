import { VaultedClientError } from "../lib/vaultedClient";
import { useState, type FormEvent } from "react";
import { cn } from "../lib/utils";
import { FormError, Modal, ModalCloseButton, ModalTitle } from "./Modal";
import {
  AUTH_ERRORS,
  validateLoginInput,
  validateRegisterInput,
} from "../lib/authValidation";

type AuthMode = "login" | "register";

const labelClass = "mb-1.5 block text-xs font-medium text-muted";

const inputClass =
  "w-full rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-sm text-ink transition-colors hover:border-white/20 focus:border-white/40";

const hintClass = "mt-1.5 text-xs text-subtle";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Rejects with a user-facing message when login fails; so does onRegister. */
  onLogin: (username: string, password: string) => Promise<void>;
  onRegister: (username: string, password: string) => Promise<void>;
}

export function AuthModal({ isOpen, onClose, onLogin, onRegister }: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const clearError = () => {
    if (error) setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedUsername = username.trim();
    const validationError =
      mode === "login"
        ? validateLoginInput(trimmedUsername, password)
        : validateRegisterInput(trimmedUsername, password);

    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "login") {
        await onLogin(trimmedUsername, password);
      } else {
        await onRegister(trimmedUsername, password);
      }
      setUsername("");
      setPassword("");
      onClose();
    } catch (err) {
      setError(err instanceof VaultedClientError ? err.message : AUTH_ERRORS.generic);
    } finally {
      setSubmitting(false);
    }
  };

  const usernameId = "auth-username";
  const passwordId = "auth-password";
  const errorId = "auth-error";
  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
  };
  const tabClass = (active: boolean) =>
    cn(
      "-mb-px min-h-11 border-b-2 text-sm font-medium transition-colors",
      active ? "border-white text-ink" : "border-transparent text-muted hover:text-ink"
    );

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="max-w-md">
      <div className="flex items-center justify-between gap-4 px-6 pt-5">
        <ModalTitle className="text-base font-semibold normal-case tracking-normal text-ink">Your Account</ModalTitle>
        <ModalCloseButton onClose={onClose} />
      </div>

      <div className="mt-3 flex gap-6 border-b border-white/5 px-6">
        <button
          type="button"
          aria-pressed={mode === "login"}
          onClick={() => switchMode("login")}
          className={tabClass(mode === "login")}
        >
          Login
        </button>
        <button
          type="button"
          aria-pressed={mode === "register"}
          onClick={() => switchMode("register")}
          className={tabClass(mode === "register")}
        >
          Create Account
        </button>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-5 px-6 py-6">
        <div>
          <label htmlFor={usernameId} className={labelClass}>
            Username
          </label>
          <input
            id={usernameId}
            data-autofocus
            type="text"
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              clearError();
            }}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={24}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className={inputClass}
          />
          {mode === "register" && <p className={hintClass}>3–24 letters, numbers or underscores.</p>}
        </div>
        <div>
          <label htmlFor={passwordId} className={labelClass}>
            Password
          </label>
          <input
            id={passwordId}
            type="password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              clearError();
            }}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className={inputClass}
          />
          {mode === "register" && <p className={hintClass}>At least 6 characters.</p>}
        </div>

        {error && (
          <div id={errorId}>
            <FormError>{error}</FormError>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="min-h-11 w-full rounded-lg bg-white px-5 text-sm font-semibold text-black transition-colors hover:bg-gray-200 disabled:cursor-not-allowed disabled:bg-white/60"
        >
          {submitting ? "Please wait…" : mode === "login" ? "Login" : "Create Account"}
        </button>
      </form>
    </Modal>
  );
}
