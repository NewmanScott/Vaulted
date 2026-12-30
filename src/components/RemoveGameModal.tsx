import { Game } from "../types";
import { destructiveButtonClass, secondaryButtonClass } from "./controlStyles";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "./Modal";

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
      <ModalHeader onClose={onClose}>Remove {game?.title}?</ModalHeader>
      <ModalBody>
        <p className="text-sm text-muted">Its rating, status and notes go with it. You can undo for a few seconds.</p>
      </ModalBody>
      {/* Stacked on a phone, with the safe choice on top: a slip here loses more than in other dialogs. */}
      <ModalFooter className="max-sm:flex-col max-sm:items-stretch">
        <button type="button" data-autofocus onClick={onClose} className={secondaryButtonClass}>
          Cancel
        </button>
        <button type="button" onClick={handleRemove} className={destructiveButtonClass}>
          Remove
        </button>
      </ModalFooter>
    </Modal>
  );
}
