import { useEffect } from 'react';

export function UndoToast({ message, onUndo, onTimeout }: { message: string; onUndo(): void; onTimeout(): void }) {
  useEffect(() => {
    const t = setTimeout(onTimeout, 5000);
    return () => clearTimeout(t);
  }, [message, onTimeout]);
  return (
    <div className="toast" role="status">
      <span>{message}</span>
      <button type="button" className="link-btn" onClick={onUndo}>Undo</button>
    </div>
  );
}
