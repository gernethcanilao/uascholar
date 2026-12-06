'use client';

import { useFormStatus } from 'react-dom';
import styles from './ConfirmButton.module.css';

/**
 * Submit button that asks for confirmation first (used for destructive actions).
 * variant: link (red text, the default) | button (bordered danger button, sized like SubmitButton)
 * `form` submits a form elsewhere on the page (by id); then pass `pending` too, because useFormStatus
 * only follows the parent form.
 */
export default function ConfirmButton({ children, message = 'Are you sure?', variant = 'link', form, pending: pendingProp }) {
  const status = useFormStatus();
  const pending = pendingProp ?? status.pending;

  function handleClick(event) {
    if (!window.confirm(message)) event.preventDefault();
  }

  return (
    <button type="submit" form={form} className={variant === 'button' ? styles.outlined : styles.button} onClick={handleClick} disabled={pending}>
      {pending ? 'Working...' : children}
    </button>
  );
}
