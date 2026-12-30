import { VaultedClientError } from "../lib/vaultedClient";
import { useState, useEffect, useRef, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { UserProfile } from "../types";
import { ChangePasswordForm } from "./ChangePasswordForm";
import { fieldInputClass, fieldLabelClass, primaryButtonClass, secondaryButtonClass } from "./controlStyles";
import { FormError, Modal, ModalBody, ModalFooter, ModalHeader, ModalLoading } from "./Modal";

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Rejects with a user-facing message, as does onLoad. */
  onSave: (profile: Omit<UserProfile, "username">) => Promise<void>;
  onLoad: () => Promise<UserProfile>;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void>;
}

function messageOf(err: unknown, fallback: string): string {
  return err instanceof VaultedClientError ? err.message : fallback;
}

export function ProfileModal({ isOpen, onClose, onSave, onLoad, onChangePassword }: ProfileModalProps) {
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
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordChanged, setPasswordChanged] = useState(false);
  const changePasswordRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    setChangingPassword(false);
    setPasswordChanged(false);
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

  /** Back to the profile fields, which keep any unsaved edits, with focus where it was. */
  const showProfile = (changed: boolean) => {
    flushSync(() => {
      setChangingPassword(false);
      setPasswordChanged(changed);
    });
    changePasswordRef.current?.focus();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="max-w-lg">
      <ModalHeader onClose={onClose}>{changingPassword ? "Change password" : "Profile"}</ModalHeader>

      {changingPassword ? (
        <ChangePasswordForm
          onCancel={() => showProfile(false)}
          onSubmit={async (currentPassword, newPassword) => {
            await onChangePassword(currentPassword, newPassword);
            showProfile(true);
          }}
        />
      ) : loading ? (
        <ModalBody>
          <ModalLoading>Loading profile…</ModalLoading>
        </ModalBody>
      ) : (
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
          <ModalBody className="space-y-5">
            <div>
              <p className={fieldLabelClass} id="profile-username-label">Username</p>
              <div className="break-words text-sm text-ink" aria-labelledby="profile-username-label">
                {profile.username}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="profile-first-name" className={fieldLabelClass}>First name</label>
                <input
                  id="profile-first-name"
                  type="text"
                  data-autofocus
                  value={profile.firstName}
                  onChange={(e) => setProfile({ ...profile, firstName: e.target.value })}
                  autoComplete="given-name"
                  maxLength={50}
                  className={fieldInputClass}
                />
              </div>
              <div>
                <label htmlFor="profile-last-name" className={fieldLabelClass}>Last name</label>
                <input
                  id="profile-last-name"
                  type="text"
                  value={profile.lastName}
                  onChange={(e) => setProfile({ ...profile, lastName: e.target.value })}
                  autoComplete="family-name"
                  maxLength={50}
                  className={fieldInputClass}
                />
              </div>
            </div>

            <div>
              <label htmlFor="profile-dob" className={fieldLabelClass}>Date of birth</label>
              <input
                id="profile-dob"
                type="date"
                value={profile.dateOfBirth}
                onChange={(e) => setProfile({ ...profile, dateOfBirth: e.target.value })}
                autoComplete="bday"
                className={fieldInputClass}
              />
            </div>

            <div>
              <label htmlFor="profile-email" className={fieldLabelClass}>Email</label>
              <input
                id="profile-email"
                type="email"
                value={profile.email}
                onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                autoComplete="email"
                maxLength={120}
                aria-invalid={error ? true : undefined}
                aria-describedby="profile-email-hint"
                className={fieldInputClass}
              />
              <p id="profile-email-hint" className="mt-1.5 text-xs text-muted">Used for your account only.</p>
            </div>

            <div>
              <p className={fieldLabelClass}>Password</p>
              <button
                ref={changePasswordRef}
                type="button"
                onClick={() => setChangingPassword(true)}
                aria-describedby={passwordChanged ? "profile-password-changed" : undefined}
                className={secondaryButtonClass}
              >
                Change password
              </button>
              {passwordChanged && (
                <p id="profile-password-changed" className="mt-1.5 text-xs text-muted">
                  Password changed. You're signed out everywhere else.
                </p>
              )}
            </div>

            {error && <FormError>{error}</FormError>}
          </ModalBody>

          <ModalFooter>
            <button
              type="button"
              onClick={onClose}
              className={secondaryButtonClass}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={primaryButtonClass}
            >
              {submitting ? "Saving…" : "Save profile"}
            </button>
          </ModalFooter>
        </form>
      )}
    </Modal>
  );
}
