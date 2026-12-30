import { useState, type FormEvent } from "react";
import { AUTH_ERRORS } from "../lib/authValidation";
import type { ExportFormat } from "../lib/collectionExport";
import { VaultedClientError } from "../lib/vaultedClient";
import { destructiveButtonClass, fieldInputClass, fieldLabelClass, secondaryButtonClass } from "./controlStyles";
import { FormError, ModalBody, ModalFooter } from "./Modal";

const ERROR_ID = "delete-account-error";
const WARNING_ID = "delete-account-warning";
const EXPORT_ID = "delete-account-export";
const FORMATS: ExportFormat[] = ["csv", "json"];

interface DeleteAccountFormProps {
  onCancel: () => void;
  /** Resolves once the file is saved or the failure has been shown. */
  onExport: (format: ExportFormat) => Promise<void>;
  /** Rejects with a user-facing message when the account wasn't deleted. */
  onSubmit: (password: string) => Promise<void>;
}

/** Takes the place of the profile fields in the Profile dialog. */
export function DeleteAccountForm({ onCancel, onExport, onSubmit }: DeleteAccountFormProps) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // Deleting during an export would leave nothing to export.
  const busy = exporting || submitting;

  const handleExport = async (format: ExportFormat) => {
    if (busy) return;
    setExporting(true);
    await onExport(format);
    setExporting(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(password ? null : AUTH_ERRORS.currentPasswordRequired);
    if (!password) return;

    setSubmitting(true);
    try {
      await onSubmit(password);
    } catch (err) {
      setError(err instanceof VaultedClientError ? err.message : AUTH_ERRORS.generic);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
      <ModalBody className="space-y-5">
        <p id={WARNING_ID} className="text-sm text-ink">
          This permanently deletes your account, your profile and every Game in your Collection. They can't be recovered.
        </p>

        <div role="group" aria-labelledby={EXPORT_ID}>
          <p id={EXPORT_ID} className={fieldLabelClass}>Export your Collection first to keep a copy</p>
          <div className="flex flex-wrap gap-3">
            {FORMATS.map((format) => (
              <button
                key={format}
                type="button"
                onClick={() => void handleExport(format)}
                aria-disabled={busy}
                className={secondaryButtonClass}
              >
                Export {format.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="delete-account-password" className={fieldLabelClass}>Current password</label>
          <input
            id="delete-account-password"
            type="password"
            autoFocus
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError(null);
            }}
            autoComplete="current-password"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${WARNING_ID} ${ERROR_ID}` : WARNING_ID}
            className={fieldInputClass}
          />
        </div>

        {error && (
          <div id={ERROR_ID}>
            <FormError>{error}</FormError>
          </div>
        )}
      </ModalBody>

      {/* Stacked on a phone with the safe choice on top, as in Remove. */}
      <ModalFooter className="max-sm:flex-col max-sm:items-stretch">
        <button type="button" onClick={onCancel} disabled={submitting} className={secondaryButtonClass}>
          Cancel
        </button>
        <button type="submit" aria-disabled={busy} className={destructiveButtonClass}>
          {submitting ? "Deleting…" : "Delete account"}
        </button>
      </ModalFooter>
    </form>
  );
}
