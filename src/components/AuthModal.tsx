import { VaultedClientError } from "../lib/vaultedClient";
import { useState, type FormEvent } from "react";
import { cn } from "../lib/utils";
import { FormError, Modal, ModalHeader, fieldInputClass, fieldLabelClass, primaryButtonClass } from "./Modal";
import {
  AUTH_ERRORS,
  validateLoginInput,
  validateRegisterInput,
} from "../lib/authValidation";

type AuthMode = "login" | "register";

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
  const toggleClass = (active: boolean) =>
    cn(
      "flex-1 min-h-10 rounded-full text-[10px] font-black uppercase tracking-widest transition-colors",
      active ? "bg-white text-black" : "text-muted hover:text-white"
    );

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="max-w-md">
      <div className="p-6 sm:p-10">
        <ModalHeader onClose={onClose}>Vault Access</ModalHeader>

        <div className="mb-8 flex gap-2 rounded-full border border-white/5 bg-white/5 p-1">
          <button
            type="button"
            aria-pressed={mode === "login"}
            onClick={() => { setMode("login"); setError(null); }}
            className={toggleClass(mode === "login")}
          >
            Login
          </button>
          <button
            type="button"
            aria-pressed={mode === "register"}
            onClick={() => { setMode("register"); setError(null); }}
            className={toggleClass(mode === "register")}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-6">
          <div>
            <label htmlFor={usernameId} className={fieldLabelClass}>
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
              className={fieldInputClass}
            />
            {mode === "register" && (
              <p className="mt-2 text-xs text-subtle">3–24 letters, numbers or underscores.</p>
            )}
          </div>
          <div>
            <label htmlFor={passwordId} className={fieldLabelClass}>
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
              className={fieldInputClass}
            />
            {mode === "register" && (
              <p className="mt-2 text-xs text-subtle">At least 6 characters.</p>
            )}
          </div>

          {error && (
            <div id={errorId}>
              <FormError>{error}</FormError>
            </div>
          )}

          <button type="submit" disabled={submitting} className={cn(primaryButtonClass, "w-full")}>
            {submitting ? "Please wait…" : mode === "login" ? "Login" : "Create Account"}
          </button>
        </form>
      </div>
    </Modal>
  );
}
