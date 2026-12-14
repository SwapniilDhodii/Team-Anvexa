import { useEffect, useId, useRef, type ReactNode } from "react";
import { IconButton } from "./IconButton";

interface DialogProps {
  open: boolean;
  title: string;
  onClose: () => void;
  actions?: ReactNode;
  children: ReactNode;
}

/**
 * Modal dialog built on native `<dialog>`: opens via `showModal()` in browsers,
 * handles Escape (`cancel`) and backdrop clicks cleanly, and returns focus to the
 * element that triggered it upon dismissal.
 */
export function Dialog({ open, title, onClose, actions, children }: DialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const supportsShowModal =
    typeof HTMLDialogElement !== "undefined" &&
    typeof HTMLDialogElement.prototype.showModal === "function";

  useEffect(() => {
    if (!open || typeof document === "undefined") {
      return;
    }

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const dialogEl = dialogRef.current;
    if (dialogEl && supportsShowModal && !dialogEl.open) {
      dialogEl.showModal();
    }

    return () => {
      if (dialogEl && supportsShowModal && dialogEl.open) {
        dialogEl.close();
      }
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === "function") {
        previousFocusRef.current.focus();
      }
      previousFocusRef.current = null;
    };
  }, [open, supportsShowModal]);

  if (!open) {
    return null;
  }

  return (
    <dialog
      ref={dialogRef}
      open={supportsShowModal ? undefined : true}
      className="br-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) {
          onClose();
        }
      }}
    >
      <div className="br-dialog-inner">
        <div className="br-dialog-header">
          <h2 id={titleId} className="br-dialog-title">
            {title}
          </h2>
          <IconButton icon="close" ariaLabel={`Close ${title} dialog`} onClick={onClose} />
        </div>

        <div className="br-dialog-body">{children}</div>

        {actions && <div className="br-dialog-actions">{actions}</div>}
      </div>
    </dialog>
  );
}
