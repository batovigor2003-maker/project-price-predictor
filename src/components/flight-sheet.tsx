import { X } from 'lucide-react';
import { Button } from './ui/button';

export function FlightSheetHeader({ title, titleId, closeLabel, onClose, autoFocus }: {
  title: string;
  titleId: string;
  closeLabel: string;
  onClose: () => void;
  autoFocus?: boolean;
}) {
  return (
    <header className="flight-sheet-header">
      <span className="flight-sheet-handle" aria-hidden="true"/>
      <div className="flex items-center justify-between gap-2">
        <h2 id={titleId} className="text-lg font-semibold">{title}</h2>
        <button type="button" autoFocus={autoFocus} aria-label={closeLabel} onClick={onClose} className="action-control grid size-11 shrink-0 place-items-center rounded-full bg-[var(--field)] text-[var(--muted)] hover:bg-[var(--line)] hover:text-[var(--ink)]">
          <X size={18} aria-hidden="true"/>
        </button>
      </div>
    </header>
  );
}

export function FlightSheetFooter({ onConfirm, disabled, busy }: {
  onConfirm: () => void;
  disabled?: boolean;
  busy?: boolean;
}) {
  return (
    <footer className="flight-sheet-footer">
      <Button type="button" disabled={disabled} aria-busy={busy} onClick={onConfirm} className="w-full">Готово</Button>
    </footer>
  );
}
