import { VaultedClientError } from "../lib/vaultedClient";
import { useState, useEffect, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { UserProfile } from "../types";
import { FormError, Modal, ModalCloseButton, ModalTitle } from "./Modal";

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Rejects with a user-facing message, as does onLoad. */
  onSave: (profile: Omit<UserProfile, "username">) => Promise<void>;
  onLoad: () => Promise<UserProfile>;
}

const labelClass = "mb-1.5 block text-xs font-medium text-muted";

const inputClass =
  "w-full rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-sm text-ink transition-colors placeholder:text-subtle hover:border-white/20 focus:border-white/40";

const readOnlyClass =
  "w-full cursor-default rounded-lg bg-white/[0.02] px-3.5 py-2.5 text-sm text-muted ring-1 ring-inset ring-white/5";

function messageOf(err: unknown, fallback: string): string {
  return err instanceof VaultedClientError ? err.message : fallback;
}

export function ProfileModal({ isOpen, onClose, onSave, onLoad }: ProfileModalProps) {
  const [profile, setProfile] = useState<UserProfile>({
    username: "",
    firstName: "",
    lastName: "",
    email: "",
    dateOfBirth: "",
  });
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    setLoading(true);
    setError(null);
    onLoad()
      .then(setProfile)
      .catch((err) => setError(messageOf(err, "Your profile couldn't be loaded. Try again.")))
      .finally(() => setLoading(false));
  }, [isOpen, onLoad]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { username: _username, ...editableProfile } = profile;
      await onSave(editableProfile);
      onClose();
    } catch (err) {
      setError(messageOf(err, "Your profile couldn't be saved. Try again."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="max-h-[90vh] max-w-lg">
      <div className="flex max-h-[90vh] flex-col">
        <div className="flex items-center justify-between gap-4 border-b border-white/5 px-6 py-4">
          <ModalTitle className="text-base font-semibold normal-case tracking-normal text-ink">Profile</ModalTitle>
          <ModalCloseButton onClose={onClose} />
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-subtle" role="status">
            <Loader2 className="size-6 animate-spin" aria-hidden />
            <p className="text-xs">Loading profile…</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
            <div className="space-y-5 overflow-y-auto px-6 py-6">
              <div>
                <p className={labelClass} id="profile-username-label">Username</p>
                <div className={readOnlyClass} aria-labelledby="profile-username-label">
                  {profile.username}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="profile-first-name" className={labelClass}>First Name</label>
                  <input
                    id="profile-first-name"
                    type="text"
                    data-autofocus
                    value={profile.firstName}
                    onChange={(e) => setProfile({ ...profile, firstName: e.target.value })}
                    autoComplete="given-name"
                    maxLength={50}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="profile-last-name" className={labelClass}>Last Name</label>
                  <input
                    id="profile-last-name"
                    type="text"
                    value={profile.lastName}
                    onChange={(e) => setProfile({ ...profile, lastName: e.target.value })}
                    autoComplete="family-name"
                    maxLength={50}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="profile-dob" className={labelClass}>Date of Birth</label>
                <input
                  id="profile-dob"
                  type="date"
                  value={profile.dateOfBirth}
                  onChange={(e) => setProfile({ ...profile, dateOfBirth: e.target.value })}
                  autoComplete="bday"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="profile-email" className={labelClass}>Email</label>
                <input
                  id="profile-email"
                  type="email"
                  value={profile.email}
                  onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                  autoComplete="email"
                  maxLength={120}
                  aria-invalid={error ? true : undefined}
                  aria-describedby="profile-email-hint"
                  className={inputClass}
                />
                <p id="profile-email-hint" className="mt-1.5 text-xs text-subtle">Used for your account only.</p>
              </div>

              {error && <FormError>{error}</FormError>}
            </div>

            <div className="flex shrink-0 justify-end gap-3 border-t border-white/5 px-6 py-4">
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 rounded-lg px-4 text-sm font-medium text-muted transition-colors hover:bg-white/5 hover:text-ink"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-11 rounded-lg bg-white px-5 text-sm font-semibold text-black transition-colors hover:bg-gray-200 disabled:cursor-not-allowed disabled:bg-white/60"
              >
                {submitting ? "Saving…" : "Save Profile"}
              </button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
