import { FormEvent, useState } from 'react';
import { redeem } from '../lib/playgate';

/** Box where a kid types the play-time code from their learning site. Sits on a light panel (bp-panel). */
export default function CodeEntry({ autoFocus = false }: { autoFocus?: boolean }) {
  const [text, setText] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    const r = redeem(text);
    if (r.ok && r.parent) {
      const until = new Date(r.until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      setMsg({ ok: true, text: `Parent code: every game is open until ${until}.` });
      setText('');
    } else if (r.ok) {
      setMsg({ ok: true, text: `Nice, ${r.name}! +${r.minutes} minutes of play time.` });
      setText('');
    } else {
      setMsg({ ok: false, text: r.reason });
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 w-full max-w-sm">
      <label htmlFor="play-code" className="text-base font-extrabold text-ink/75">
        Play-time code
      </label>
      <div className="flex gap-2">
        <input
          id="play-code"
          value={text}
          onChange={(e) => setText(e.target.value.toUpperCase())}
          placeholder="ABC-123"
          autoFocus={autoFocus}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={9}
          className="bp-field min-w-0 flex-1 font-mono text-2xl tracking-widest uppercase"
        />
        <button type="submit" className="bp-btn">
          Use code
        </button>
      </div>
      {msg && (
        <p key={msg.text} role="status" className={`font-bold ${msg.ok ? 'bp-pop text-emerald-800' : 'bp-shake text-red-700'}`}>
          {msg.text}
        </p>
      )}
    </form>
  );
}
