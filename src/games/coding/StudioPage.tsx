import { CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import NotFound from '../../components/NotFound';
import { getGameMeta } from '../../lib/games';
import { Icon } from './icons';
import { Project } from './model';
import Player from './Player';
import { isQuiet, setQuiet, wake } from './sound';
import { STARTERS } from './starters';
import { loadGame, saveGame } from './store';
import Studio from './Studio';
import './coding.css';

function SoundButton() {
  const [quiet, set] = useState(isQuiet);
  return (
    <button type="button" className="cq-round" onClick={() => { setQuiet(!quiet); set(!quiet); wake(); }} aria-label={quiet ? 'Turn sound on' : 'Turn sound off'} aria-pressed={quiet}>
      <Icon name={quiet ? 'quiet' : 'sound'} />
    </button>
  );
}

/** A game on the whole screen. */
export function FullPlay({ project, onLeave }: { project: Project; onLeave: () => void }) {
  const [run, setRun] = useState(1);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onLeave();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onLeave]);
  return (
    <div className="cq-fullpage" role="dialog" aria-label={project.name}>
      <header>
        <button type="button" className="cq-round" onClick={onLeave} aria-label="Stop playing"><Icon name="x" /></button>
        <h1>{project.name}</h1>
        <SoundButton />
        <button type="button" className="cq-round" onClick={() => { wake(); setRun((r) => r + 1); }} aria-label="Start again"><Icon name="again" /></button>
      </header>
      <Player key={run} project={project} level={0} run={run} full onAgain={() => setRun((r) => r + 1)} />
    </div>
  );
}

const tint = { '--tint': getGameMeta('coding')?.tint } as CSSProperties;

/** Building a game of your own. Every change is saved as it's made. */
export function MakePage() {
  const { id = '' } = useParams();
  const [found] = useState(() => loadGame(id));
  const [now, setNow] = useState<Project | null>(found);
  const past = useRef<Project[]>([]);
  const future = useRef<Project[]>([]);
  const merging = useRef<{ key?: string; at: number }>({ at: 0 });
  const [saved, setSaved] = useState<'yes' | 'saving' | 'no'>('yes');
  const [full, setFull] = useState(false);
  const latest = useRef(now);
  latest.current = now;

  const change = useCallback((p: Project, merge?: string) => {
    const t = Date.now();
    const same = merge && merging.current.key === merge && t - merging.current.at < 1500;
    if (!same && latest.current) past.current = [...past.current.slice(-79), latest.current];
    merging.current = { key: merge, at: t };
    future.current = [];
    setSaved('saving');
    setNow({ ...p, updated: t });
  }, []);
  const step = useCallback((from: typeof past, to: typeof past) => {
    const p = from.current.pop();
    if (!p || !latest.current) return;
    to.current.push(latest.current);
    merging.current = { at: 0 };
    setSaved('saving');
    setNow({ ...p, updated: Date.now() });
  }, []);
  const undo = useCallback(() => step(past, future), [step]);
  const redo = useCallback(() => step(future, past), [step]);

  useEffect(() => {
    if (!now || now === found) return;
    const t = window.setTimeout(() => setSaved(saveGame(now) ? 'yes' : 'no'), 350);
    return () => window.clearTimeout(t);
  }, [now, found]);
  // leaving, closing the tab or switching apps saves right away
  useEffect(() => {
    const keep = () => latest.current && latest.current !== found && saveGame(latest.current);
    window.addEventListener('pagehide', keep);
    document.addEventListener('visibilitychange', keep);
    return () => {
      keep();
      window.removeEventListener('pagehide', keep);
      document.removeEventListener('visibilitychange', keep);
    };
  }, [found]);
  const leave = useCallback(() => setFull(false), []);

  if (!now) return <NotFound />;
  return (
    <div className="h-dvh flex flex-col overflow-hidden" style={tint}>
      <header className="bp-bar cq-bar">
        <Link to="/coding" className="bp-bar-home" aria-label="Back to Code Quest">← <span className="max-sm:hidden">Code Quest</span></Link>
        <input className="cq-name" value={now.name} maxLength={28} onChange={(e) => change({ ...now, name: e.target.value }, 'name')} aria-label="Name of your game" />
        <span className={`cq-saved ${saved === 'no' ? 'is-bad' : ''}`} role="status">
          {saved === 'no' ? 'Not saved: this browser is out of space' : saved === 'yes' ? <><Icon name="check" size={18} /> Saved</> : 'Saving…'}
        </span>
        <button type="button" className="cq-round" onClick={undo} disabled={!past.current.length} aria-label="Undo"><Icon name="undo" /></button>
        <button type="button" className="cq-round" onClick={redo} disabled={!future.current.length} aria-label="Redo"><Icon name="redo" /></button>
        <SoundButton />
      </header>
      <main className="bp-play flex-1 min-h-0 flex flex-col">
        <Studio project={now} onChange={change} onUndo={undo} onRedo={redo} onFull={() => setFull(true)} />
      </main>
      {full && <FullPlay project={now} onLeave={leave} />}
    </div>
  );
}

/** Playing a finished game: one of your own, or a ready-made one. */
export function PlayPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [project] = useState(() => STARTERS.find((s) => s.project.id === id)?.project ?? loadGame(id));
  const leave = useCallback(() => navigate('/coding'), [navigate]);
  if (!project) return <NotFound />;
  return <FullPlay project={project} onLeave={leave} />;
}
