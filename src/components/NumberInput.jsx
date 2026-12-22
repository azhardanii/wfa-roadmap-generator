import React, { useLayoutEffect, useReducer, useRef } from 'react';

const digitsOf = (v) => String(v ?? '').replace(/\D/g, '').replace(/^0+(?=\d)/, '');
const show = (raw) => (raw ? Number(raw).toLocaleString('id-ID') : '');

export default function NumberInput({ value, onChange, onKeyDown, maxDigits = 12, ...rest }) {
  const ref = useRef(null);
  const [, rerender] = useReducer((x) => x + 1, 0);
  const digitsAfterCaret = useRef(null);
  const raw = digitsOf(value);

  useLayoutEffect(() => {
    const el = ref.current;
    const keep = digitsAfterCaret.current;
    if (!el || keep === null || document.activeElement !== el) return;
    digitsAfterCaret.current = null;
    let pos = el.value.length;
    let seen = 0;
    while (pos > 0 && seen < keep) {
      pos -= 1;
      if (/\d/.test(el.value[pos])) seen += 1;
    }
    el.setSelectionRange(pos, pos);
  });

  return (
    <input
      ref={ref}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      {...rest}
      value={show(raw)}
      onKeyDown={(e) => {
        const t = e.currentTarget;
        const at = t.selectionStart;
        if (at === t.selectionEnd && at !== null) {
          if (e.key === 'Backspace' && at > 0 && t.value[at - 1] === '.') t.setSelectionRange(at - 1, at - 1);
          if (e.key === 'Delete' && t.value[at] === '.') t.setSelectionRange(at + 1, at + 1);
        }
        onKeyDown?.(e);
      }}
      onChange={(e) => {
        const t = e.target;
        const caret = t.selectionStart ?? t.value.length;
        digitsAfterCaret.current = t.value.slice(caret).replace(/\D/g, '').length;
        onChange(digitsOf(t.value).slice(0, maxDigits));
        rerender();
      }}
    />
  );
}
