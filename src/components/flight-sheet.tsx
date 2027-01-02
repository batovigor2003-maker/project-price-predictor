import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { X } from 'lucide-react';
import { Button } from './ui/button';

const dismissDistance = 72;

export function FlightSheet({
  title,
  titleId,
  closeLabel,
  trigger,
  className,
  children,
  footer,
  beforeConfirm,
  headerAction,
  busy,
  confirmDisabled,
  onConfirm,
  onClose,
  focusAfterConfirm,
  restoreFocusOnClose = false,
}: {
  title: string;
  titleId: string;
  closeLabel: string;
  trigger: HTMLElement;
  className: string;
  children: ReactNode;
  headerAction?: ReactNode;
  beforeConfirm?: ReactNode;
  footer?: ReactNode | ((dismiss: () => void) => ReactNode);
  busy?: boolean;
  confirmDisabled?: boolean;
  onConfirm?: () => void;
  onClose: () => void;
  restoreFocusOnClose?: boolean;
  focusAfterConfirm?: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const closeAction = useRef<(() => void) | null>(null);
  const restoreTriggerFocus = useRef(true);
  const startedOnBackdrop = useRef(false);
  const drag = useRef<{ pointerId: number; startY: number } | null>(null);
  const [confirming, setConfirming] = useState(false);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const root = document.documentElement;
    const { scrollX, scrollY } = window;
    const gutter = window.innerWidth - root.clientWidth;
    document.body.style.setProperty('--flight-sheet-scroll', `-${scrollY}px`);
    document.body.style.setProperty('--flight-sheet-gutter', `${gutter}px`);
    root.classList.add('flight-sheet-open');
    titleRef.current?.setAttribute('autofocus', '');
    dialog.showModal();
    titleRef.current?.focus({ preventScroll: true });
    return () => {
      root.classList.remove('flight-sheet-open');
      document.body.style.removeProperty('--flight-sheet-scroll');
      document.body.style.removeProperty('--flight-sheet-gutter');
      dialog.close();
      window.scrollTo({ top: scrollY, left: scrollX, behavior: 'instant' });
      if (restoreTriggerFocus.current) {
        trigger.focus({ preventScroll: true });
      } else if (document.activeElement === trigger) {
        trigger.blur();
      }
    };
  }, [trigger]);

  function finishClose() {
    const finish = closeAction.current;
    closeAction.current = null;
    finish?.();
  }

  function close(confirm = false, focusTrigger = true) {
    const dialog = dialogRef.current;
    if (!dialog || closeAction.current || busy) return;
    if (confirm && focusAfterConfirm) {
      // Release the modal and move focus in the same gesture so mobile Safari can open the keyboard.
      restoreTriggerFocus.current = false;
      flushSync(() => {
        onConfirm?.();
        onClose();
      });
      focusAfterConfirm();
      return;
    }
    restoreTriggerFocus.current = focusTrigger || restoreFocusOnClose;
    closeAction.current = () => {
      if (confirm) onConfirm?.();
      onClose();
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finishClose();
      return;
    }
    if (confirm) setConfirming(true);
    dialog.style.setProperty('--sheet-close-start', getComputedStyle(dialog).transform);
    dialog.classList.add('is-closing');
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (
      busy ||
      event.pointerType === 'mouse' ||
      !event.isPrimary ||
      closeAction.current ||
      drag.current
    )
      return;
    drag.current = { pointerId: event.pointerId, startY: event.clientY };
    dialogRef.current?.classList.add('is-dragging');
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const gesture = drag.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const distance = Math.max(0, event.clientY - gesture.startY);
    dialogRef.current?.style.setProperty('--sheet-drag', `${distance}px`);
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    const gesture = drag.current;
    const dialog = dialogRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId || !dialog) return;
    drag.current = null;
    if (event.type === 'pointerup' && event.clientY - gesture.startY >= dismissDistance)
      close(false, false);
    dialog.classList.remove('is-dragging');
    dialog.style.removeProperty('--sheet-drag');
  }

  return (
    <dialog
      ref={dialogRef}
      className={`flight-sheet ${className}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onPointerDown={(event) => {
        startedOnBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && startedOnBackdrop.current) {
          close(false, event.detail === 0);
        }
      }}
      onKeyDownCapture={(event) => {
        if (closeAction.current) event.preventDefault();
      }}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget && event.animationName === 'flight-sheet-exit')
          finishClose();
      }}
    >
      <div className="flight-sheet-content">
        <header className="flight-sheet-header">
          <div
            className="flight-sheet-grip"
            aria-hidden="true"
            onPointerDown={startDrag}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onLostPointerCapture={endDrag}
          >
            <span className="flight-sheet-handle" />
          </div>
          <div className="flex items-center justify-between gap-2">
            <h2
              ref={titleRef}
              id={titleId}
              tabIndex={-1}
              className="flight-sheet-title text-lg font-semibold"
            >
              {title}
            </h2>
            {headerAction ?? (
              <button
                type="button"
                aria-label={closeLabel}
                onClick={(event) => close(false, event.detail === 0)}
                className="action-control grid size-11 shrink-0 place-items-center rounded-full bg-[var(--field)] text-[var(--muted)] hover:bg-[var(--line)] hover:text-[var(--ink)]"
              >
                <X size={18} aria-hidden="true" />
              </button>
            )}
          </div>
        </header>
        {children}
        <footer className="flight-sheet-footer">
          {beforeConfirm}
          {typeof footer === 'function'
            ? footer(close)
            : (footer ?? (
                <Button
                  type="button"
                  disabled={confirmDisabled}
                  aria-busy={confirming || undefined}
                  onClick={(event) => close(true, event.detail === 0)}
                  className="w-full"
                >
                  Готово
                </Button>
              ))}
        </footer>
      </div>
    </dialog>
  );
}
