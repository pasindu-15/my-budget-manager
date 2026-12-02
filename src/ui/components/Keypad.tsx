const KEYS: { key: string; label?: string; op?: boolean }[] = [
  { key: '7' }, { key: '8' }, { key: '9' }, { key: '⌫', label: 'backspace', op: true },
  { key: '4' }, { key: '5' }, { key: '6' }, { key: '×', label: 'times', op: true },
  { key: '1' }, { key: '2' }, { key: '3' }, { key: '−', label: 'minus', op: true },
  { key: '0' }, { key: '000' }, { key: 'C', label: 'clear', op: true }, { key: '+', label: 'plus', op: true },
];

/** On-screen keypad: the iPhone number keyboard has no + key, and Excel-style sums need one. */
/** Applies one key to the current expression. */
export function applyKey(value: string, key: string): string {
  if (key === '⌫') return value.slice(0, -1);
  if (key === 'C') return '';
  return value + key;
}

/** Reports keys, not values, so quick taps never read a stale expression. */
export function Keypad({ onKey }: { onKey(key: string): void }) {
  const press = onKey;
  return (
    <div className="keypad">
      {KEYS.map((k) => (
        <button
          key={k.key}
          type="button"
          className={`key${k.op ? ' key--op' : ''}`}
          aria-label={k.label ?? k.key}
          onClick={() => press(k.key)}
        >
          {k.key}
        </button>
      ))}
    </div>
  );
}
