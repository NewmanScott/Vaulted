import { useState, useEffect, type FormEvent } from "react";
import { motion } from "motion/react";
import { X, Loader2 } from "lucide-react";
import { UserProfile } from "../types";

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (profile: Omit<UserProfile, "username">) => Promise<void>;
  onLoad: () => Promise<UserProfile>;
}

const inputClass =
  "w-full bg-white/5 border border-white/10 rounded-xl py-3 px-4 text-sm text-white focus:outline-none focus:border-white/30";

const readOnlyClass =
  "w-full rounded-xl border border-white/5 bg-white/[0.02] py-3 px-4 text-sm text-gray-400 cursor-default";

const labelClass = "block text-[10px] uppercase font-black tracking-[0.2em] text-gray-500 mb-3";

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
      .catch((err: any) => {
        const status = err.response?.status;
        if (status === 404) {
          setError("Profile API unavailable. Restart the dev server and try again.");
        } else {
          setError(err.response?.data?.error || "Failed to load profile.");
        }
      })
      .finally(() => setLoading(false));
  }, [isOpen, onLoad]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { username: _username, ...editableProfile } = profile;
      await onSave(editableProfile);
      onClose();
    } catch (err: any) {
      const status = err.response?.status;
      if (status === 404) {
        setError("Profile API unavailable. Restart the dev server and try again.");
      } else {
        setError(err.response?.data?.error || "Failed to save profile.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-black/95 backdrop-blur-sm"
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="relative max-h-[90vh] w-full max-w-lg overflow-hidden rounded-2xl border border-white/10 bg-[#0f0f0f] shadow-[0_0_100px_rgba(0,0,0,1)]"
      >
        <div className="max-h-[90vh] overflow-y-auto p-10">
          <div className="mb-8 flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-white/40">Profile</h2>
            <button type="button" onClick={onClose} className="text-gray-500 transition-colors hover:text-white">
              <X className="h-5 w-5" />
            </button>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 opacity-50">
              <Loader2 className="mb-4 h-6 w-6 animate-spin" />
              <p className="text-[10px] font-bold uppercase tracking-widest">Loading profile</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label className={labelClass}>Username</label>
                <div className={readOnlyClass}>{profile.username}</div>
              </div>

              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>First Name</label>
                  <input
                    type="text"
                    value={profile.firstName}
                    onChange={(e) => setProfile({ ...profile, firstName: e.target.value })}
                    autoComplete="given-name"
                    maxLength={50}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Last Name</label>
                  <input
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
                <label className={labelClass}>Date of Birth</label>
                <input
                  type="date"
                  value={profile.dateOfBirth}
                  onChange={(e) => setProfile({ ...profile, dateOfBirth: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Email</label>
                <input
                  type="email"
                  value={profile.email}
                  onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                  autoComplete="email"
                  maxLength={120}
                  className={inputClass}
                />
              </div>

              {error && (
                <p className="text-xs font-bold uppercase tracking-wide text-red-400">{error}</p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-full bg-white py-3 text-[10px] font-black uppercase tracking-widest text-black transition-colors hover:bg-gray-200 disabled:opacity-50"
              >
                {submitting ? "Saving..." : "Save Profile"}
              </button>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
}
