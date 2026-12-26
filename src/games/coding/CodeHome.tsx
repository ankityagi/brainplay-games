import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from './icons';
import { Project } from './model';
import { Sheet } from './Pickers';
import { Thumb } from './Player';
import { wake } from './sound';
import { STARTERS } from './starters';
import { deleteGame, keepCopy, listGames, newGame } from './store';
import './coding.css';

/** The big button at the top of Code Quest, and the games this child has made. */
export function MyGames() {
  const navigate = useNavigate();
  const [games, setGames] = useState(listGames);
  const [asking, setAsking] = useState<Project | null>(null);
  return (
    <section className="cq-home" aria-label="Your games">
      <h2>{games.length ? 'Your games' : 'Make your own game'}</h2>
      <div className="cq-cards">
        <button type="button" className="cq-make" onClick={() => { wake(); navigate(`/coding/make/${newGame().id}`); }}>
          <span><Icon name="add" size={54} /></span>
          Make a game
        </button>
        {games.map((g) => (
          <article key={g.id} className="cq-card">
            <button type="button" className="cq-card-pic" onClick={() => { wake(); navigate(`/coding/play/${g.id}`); }} aria-label={`Play ${g.name}`}>
              <Thumb project={g} />
              <span><Icon name="play" size={30} /></span>
            </button>
            <h3>{g.name || 'No name yet'}</h3>
            <div>
              <button type="button" className="cq-small is-go" onClick={() => { wake(); navigate(`/coding/make/${g.id}`); }}><Icon name="pencil" size={18} /> Change</button>
              <button type="button" className="cq-round" onClick={() => { keepCopy(g); setGames(listGames()); }} aria-label={`Copy ${g.name}`}><Icon name="copy" size={20} /></button>
              <button type="button" className="cq-round" onClick={() => setAsking(g)} aria-label={`Delete ${g.name}`}><Icon name="trash" size={20} /></button>
            </div>
          </article>
        ))}
      </div>
      {asking && (
        <Sheet title={`Delete ${asking.name || 'this game'}?`} onClose={() => setAsking(null)}>
          <p className="text-lg font-bold">It will be gone for good.</p>
          <div className="cq-row mt-5">
            <button type="button" className="bp-btn bp-btn-quiet" onClick={() => setAsking(null)}>Keep it</button>
            <button type="button" className="bp-btn cq-danger" onClick={() => { deleteGame(asking.id); setGames(listGames()); setAsking(null); }}>Delete</button>
          </div>
        </Sheet>
      )}
    </section>
  );
}

/** Ready-made games to play, look inside and change. */
export function ReadyGames() {
  const navigate = useNavigate();
  return (
    <section className="cq-home" aria-label="Games to play and change">
      <h2>Games to play and change</h2>
      <div className="cq-cards">
        {STARTERS.map(({ project, about }) => (
          <article key={project.id} className="cq-card">
            <button type="button" className="cq-card-pic" onClick={() => { wake(); navigate(`/coding/play/${project.id}`); }} aria-label={`Play ${project.name}`}>
              <Thumb project={project} />
              <span><Icon name="play" size={30} /></span>
            </button>
            <h3>{project.name}</h3>
            <p>{about}</p>
            <div>
              <button type="button" className="cq-small is-go" onClick={() => { wake(); navigate(`/coding/make/${keepCopy(project).id}`); }}><Icon name="pencil" size={18} /> Look inside</button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
