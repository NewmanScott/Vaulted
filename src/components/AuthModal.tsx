import { useState, type FormEvent } from "react";
import { motion } from "motion/react";
import { X } from "lucide-react";
import { cn } from "../lib/utils";
import {
  AUTH_ERRORS,
  validateLoginInput,
  validateRegisterInput,
} from "../lib/authValidation";

type AuthMode = "login" | "register";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLogin: (username: string, password: string) => Promise<void>;
  onRegister: (username: string, password: string) => Promise<void>;
}

const authErrorClass = "text-red-400 text-xs font-bold uppercase tracking-wide";

export function AuthModal({ isOpen, onClose, onLogin, onRegister }: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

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
    } catch (err: any) {
      setError(err.response?.data?.error || AUTH_ERRORS.generic);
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
        className="relative bg-[#0f0f0f] border border-white/10 w-full max-w-md rounded-2xl overflow-hidden shadow-[0_0_100px_rgba(0,0,0,1)]"
      >
        <div className="p-10">
          <div className="flex items-center justify-between mb-8">
            <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-white/40">Vault Access</h2>
            <button type="button" onClick={onClose} className="text-gray-500 hover:text-white transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex gap-2 mb-8 p-1 bg-white/5 rounded-full border border-white/5">
            <button
              type="button"
              onClick={() => { setMode("login"); setError(null); }}
              className={cn(
                "flex-1 py-2 rounded-full text-[10px] font-black uppercase tracking-widest transition-all",
                mode === "login" ? "bg-white text-black" : "text-gray-500 hover:text-white"
              )}
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => { setMode("register"); setError(null); }}
              className={cn(
                "flex-1 py-2 rounded-full text-[10px] font-black uppercase tracking-widest transition-all",
                mode === "register" ? "bg-white text-black" : "text-gray-500 hover:text-white"
              )}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-6">
            <div>
              <label className="block text-[10px] uppercase font-black tracking-[0.2em] text-gray-500 mb-3">
                Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  clearError();
                }}
                autoComplete="username"
                maxLength={24}
                className="w-full bg-white/5 border border-white/10 rounded-xl py-3 px-4 text-sm text-white focus:outline-none focus:border-white/30"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase font-black tracking-[0.2em] text-gray-500 mb-3">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearError();
                }}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                className="w-full bg-white/5 border border-white/10 rounded-xl py-3 px-4 text-sm text-white focus:outline-none focus:border-white/30"
              />
            </div>

            {error && <p className={authErrorClass}>{error}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 bg-white text-black text-[10px] font-black uppercase tracking-widest rounded-full hover:bg-gray-200 transition-colors disabled:opacity-50"
            >
              {submitting ? "Please wait..." : mode === "login" ? "Login" : "Create Account"}
            </button>
          </form>
        </div>
      </motion.div>
    </div>
  );
}
