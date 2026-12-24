import { useEffect, useRef, type ReactNode } from 'react';

interface Props {
  title: string; children: ReactNode; confirmLabel: string; tone: 'primary' | 'danger' | 'neutral';
  busy: boolean; confirmDisabled?: boolean; onConfirm: () => void; onCancel: () => void;
}

/** Modal built on <dialog> so focus trapping and Esc come from the browser. */
export function Dialog({ title, children, confirmLabel, tone, busy, confirmDisabled, onConfirm, onCancel }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog ref={ref} className="dialog" onCancel={(e) => { e.preventDefault(); if (!busy) onCancel(); }}>
      <h2>{title}</h2>
      <div className="dialog-body">{children}</div>
      <div className="dialog-actions">
        <button className="btn btn-quiet" onClick={onCancel} disabled={busy}>取消</button>
        <button className={`btn btn-${tone}`} onClick={onConfirm} disabled={busy || confirmDisabled}>
          {busy ? '處理中…' : confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
