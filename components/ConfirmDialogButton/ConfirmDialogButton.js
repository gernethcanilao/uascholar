'use client';

import { useEffect, useRef } from 'react';
import { useFormStatus } from 'react-dom';
import styles from './ConfirmDialogButton.module.css';

/**
 * Compact red outlined button that opens a confirmation dialog with Cancel and a confirm button.
 * Place it inside the <form> to submit: only the confirm button submits it; Cancel (or Esc) closes
 * the dialog and changes nothing.
 */
export default function ConfirmDialogButton({ children, title, description, confirmLabel = 'Remove', pendingLabel = 'Removing...' }) {
  const dialogRef = useRef(null);
  const { pending } = useFormStatus();
  const wasPending = useRef(false);

  // Close once the action has finished (the page refreshes with the result).
  useEffect(() => {
    if (wasPending.current && !pending) dialogRef.current?.close();
    wasPending.current = pending;
  }, [pending]);

  function handleCancelEvent(event) {
    if (pending) event.preventDefault(); // Esc does not close the dialog while saving
  }

  return (
    <>
      <button type="button" className={styles.trigger} onClick={() => dialogRef.current?.showModal()} disabled={pending}>
        {children}
      </button>

      <dialog ref={dialogRef} className={styles.dialog} onCancel={handleCancelEvent}>
        <h2 className={styles.title}>{title}</h2>
        {description && <p className={styles.description}>{description}</p>}
        <div className={styles.buttons}>
          <button type="button" className={styles.cancel} onClick={() => dialogRef.current?.close()} disabled={pending} autoFocus>
            Cancel
          </button>
          <button type="submit" className={styles.confirm} disabled={pending}>
            {pending ? pendingLabel : confirmLabel}
          </button>
        </div>
      </dialog>
    </>
  );
}
