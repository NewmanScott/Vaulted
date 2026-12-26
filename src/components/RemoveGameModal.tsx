import { Game } from "../types";
import { Modal, ModalTitle, secondaryButtonClass } from "./Modal";

interface RemoveGameModalProps {
  game: Game | null;
  onClose: () => void;
  /** Removes the Game. The delete itself waits out an Undo window, so nothing here can fail. */
  onConfirm: (game: Game) => void;
}

export function RemoveGameModal({ game, onClose, onConfirm }: RemoveGameModalProps) {
  const handleRemove = () => {
    if (!game) return;
    onConfirm(game);
    onClose();
  };

  return (
    <Modal isOpen={game !== null} onClose={onClose} className="max-w-sm">
      <div className="space-y-6 p-6 sm:p-8">
        <div className="space-y-2">
          <ModalTitle className="text-base normal-case tracking-tight text-white">
            Remove {game?.title}?
          </ModalTitle>
          <p className="text-sm text-muted">Its rating, status and notes go with it. You can undo for a few seconds.</p>
        </div>
        {/* Cancel comes first in reading order, so on a phone, where the buttons stack, the safe choice is on top. */}
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
          <button type="button" data-autofocus onClick={onClose} className={secondaryButtonClass}>
            Cancel
          </button>
          <button
            type="button"
            onClick={handleRemove}
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-danger px-5 text-[10px] font-black uppercase tracking-widest text-black transition-colors hover:bg-red-300"
          >
            Remove
          </button>
        </div>
      </div>
    </Modal>
  );
}
