import { useState, type FormEvent } from "react";
import { AUTH_ERRORS, validatePasswordChange } from "../lib/authValidation";
import { VaultedClientError } from "../lib/vaultedClient";
import { fieldInputClass, fieldLabelClass, primaryButtonClass, secondaryButtonClass } from "./controlStyles";
import { FormError, ModalBody, ModalFooter } from "./Modal";

const ERROR_ID = "password-error";
const HINT_ID = "password-hint";

interface ChangePasswordFormProps {
  onCancel: () => void;
  /** Rejects with a user-facing message when the password wasn't changed. */
  onSubmit: (currentPassword: string, newPassword: string) => Promise<void>;
}

/** Takes the place of the profile fields in the Profile dialog. */
export function ChangePasswordForm({ onCancel, onSubmit }: ChangePasswordFormProps) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const validationError = validatePasswordChange(currentPassword, newPassword);
    setError(validationError);
    if (validationError) return;

    setSubmitting(true);
    try {
      await onSubmit(currentPassword, newPassword);
    } catch (err) {
      setError(err instanceof VaultedClientError ? err.message : AUTH_ERRORS.generic);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
      <ModalBody className="space-y-5">
        <div>
          <label htmlFor="password-current" className={fieldLabelClass}>Current password</label>
          <input
            id="password-current"
            type="password"
            autoFocus
            value={currentPassword}
            onChange={(e) => {
              setCurrentPassword(e.target.value);
              setError(null);
            }}
            autoComplete="current-password"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? ERROR_ID : undefined}
            className={fieldInputClass}
          />
        </div>
        <div>
          <label htmlFor="password-new" className={fieldLabelClass}>New password</label>
          <input
            id="password-new"
            type="password"
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value);
              setError(null);
            }}
            autoComplete="new-password"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${HINT_ID} ${ERROR_ID}` : HINT_ID}
            className={fieldInputClass}
          />
          <p id={HINT_ID} className="mt-1.5 text-xs text-muted">
            At least 6 characters. Changing it signs you out everywhere else.
          </p>
        </div>

        {error && (
          <div id={ERROR_ID}>
            <FormError>{error}</FormError>
          </div>
        )}
      </ModalBody>

      <ModalFooter>
        <button type="button" onClick={onCancel} disabled={submitting} className={secondaryButtonClass}>
          Cancel
        </button>
        <button type="submit" aria-disabled={submitting} className={primaryButtonClass}>
          {submitting ? "Saving…" : "Save password"}
        </button>
      </ModalFooter>
    </form>
  );
}
