import { useState, useEffect, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { UserProfile } from "../types";
import {
  FormError,
  Modal,
  ModalHeader,
  fieldInputClass,
  fieldLabelClass,
  primaryButtonClass,
} from "./Modal";

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (profile: Omit<UserProfile, "username">) => Promise<void>;
  onLoad: () => Promise<UserProfile>;
}

const readOnlyClass =
  "w-full cursor-default rounded-xl border border-white/5 bg-white/[0.02] px-4 py-3 text-sm text-muted";

function describeProfileError(err: any, action: "load" | "save"): string {
  if (err?.response?.status === 404) {
    return "The profile service isn't reachable. Restart the server and try again.";
  }
  return err?.response?.data?.error || `Your profile couldn't be ${action === "load" ? "loaded" : "saved"}. Try again.`;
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
      .catch((err) => setError(describeProfileError(err, "load")))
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
      setError(describeProfileError(err, "save"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="max-h-[90vh] max-w-lg">
      <div className="max-h-[90vh] overflow-y-auto p-6 sm:p-10">
        <ModalHeader onClose={onClose}>Profile</ModalHeader>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-subtle" role="status">
            <Loader2 className="size-6 animate-spin" aria-hidden />
            <p className="text-xs">Loading profile…</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6" noValidate>
            <div>
              <p className={fieldLabelClass} id="profile-username-label">Username</p>
              <div className={readOnlyClass} aria-labelledby="profile-username-label">
                {profile.username}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div>
                <label htmlFor="profile-first-name" className={fieldLabelClass}>First Name</label>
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
                <label htmlFor="profile-last-name" className={fieldLabelClass}>Last Name</label>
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
              <label htmlFor="profile-dob" className={fieldLabelClass}>Date of Birth</label>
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
                className={fieldInputClass}
              />
            </div>

            {error && <FormError>{error}</FormError>}

            <button type="submit" disabled={submitting} className={`${primaryButtonClass} w-full`}>
              {submitting ? "Saving…" : "Save Profile"}
            </button>
          </form>
        )}
      </div>
    </Modal>
  );
}
