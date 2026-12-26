import { VaultedClientError } from "../lib/vaultedClient";
import { useState } from "react";
import { Game } from "../types";
import { FormError, Modal, ModalTitle, secondaryButtonClass } from "./Modal";

interface RemoveGameModalProps {
  game: Game | null;
  onClose: () => void;
  /** Rejects with a user-facing message when the game can't be removed. */
  onConfirm: (game: Game) => Promise<void>;
}

export function RemoveGameModal({ game, onClose, onConfirm }: RemoveGameModalProps) {
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    if (removing) return;
    setError(null);
    onClose();
  };

  const handleRemove = async () => {
    if (!game) return;
    setRemoving(true);
    setError(null);
    try {
      await onConfirm(game);
      onClose();
    } catch (err) {
      setError(err instanceof VaultedClientError ? err.message : "The game couldn't be removed. Try again.");
    } finally {
      setRemoving(false);
    }
  };

  return (
    <Modal isOpen={game !== null} onClose={close} className="max-w-sm">
      <div className="space-y-6 p-6 sm:p-8">
        <div className="space-y-2">
          <ModalTitle className="text-base normal-case tracking-tight text-white">
            Remove {game?.title}?
          </ModalTitle>
          <p className="text-sm text-muted">Its rating, status and notes will be deleted too.</p>
        </div>
        {error && <FormError>{error}</FormError>}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button type="button" data-autofocus onClick={close} className={secondaryButtonClass}>
            Cancel
          </button>
          <button
            type="button"
            onClick={handleRemove}
            disabled={removing}
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-danger px-5 text-[10px] font-black uppercase tracking-widest text-black transition-colors hover:bg-red-300 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {removing ? "Removing…" : "Remove"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
