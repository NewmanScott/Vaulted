import { VaultedClientError } from "../lib/vaultedClient";
import { useState, type FormEvent } from "react";
import { fieldInputClass, fieldLabelClass, primaryButtonClass, tabClass } from "./controlStyles";
import { FormError, Modal, ModalBody, ModalFooter, ModalHeader } from "./Modal";
import {
  AUTH_ERRORS,
  validateLoginInput,
  validateRegisterInput,
} from "../lib/authValidation";

type AuthMode = "login" | "register";

const hintClass = "mt-1.5 text-xs text-muted";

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

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="max-w-md">
      <ModalHeader onClose={onClose}>Your account</ModalHeader>

      <div className="flex shrink-0 gap-4 border-b border-line px-4 sm:px-5">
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
          Create account
        </button>
      </div>

      <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
        <ModalBody className="space-y-5">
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
            {mode === "register" && <p className={hintClass}>3–24 letters, numbers or underscores.</p>}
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
            {mode === "register" && <p className={hintClass}>At least 6 characters.</p>}
          </div>

          {error && (
            <div id={errorId}>
              <FormError>{error}</FormError>
            </div>
          )}
        </ModalBody>
        <ModalFooter>
          <button type="submit" disabled={submitting} className={primaryButtonClass}>
            {submitting ? "Please wait…" : mode === "login" ? "Login" : "Create account"}
          </button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
