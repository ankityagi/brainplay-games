import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GameComponentProps } from '../../lib/types';
import { LESSONS } from './lessons';
import { Project } from './model';
import { play } from './sound';
import { keepCopy } from './store';
import Studio from './Studio';
import { World } from './world';
import './coding.css';

/** One stage of Code Quest: a small game with a part missing. */
export default function CodingGame({ stage, onFinish }: GameComponentProps) {
  const lesson = LESSONS[stage - 1];
  const navigate = useNavigate();
  const [project, setProject] = useState<Project>(() => JSON.parse(JSON.stringify(lesson.project)) as Project);
  const hints = useRef(0);

  const won = (w: World, p: Project): string | null => {
    const me = p.levels[0].actors.find((a) => a.id === lesson.code)!;
    const more = lesson.nudge?.(w, me) ?? null;
    if (more) return more;
    play('yay');
    const stars = hints.current <= 1 ? 3 : hints.current <= 4 ? 2 : 1;
    window.setTimeout(
      () =>
        onFinish({
          passed: true,
          stars,
          score: 10,
          note: lesson.learned,
          extra: { label: 'Keep this game and change it', onClick: () => navigate(`/coding/make/${keepCopy(p).id}`) },
        }),
      700,
    );
    return null;
  };
  return <Studio project={project} onChange={setProject} lesson={lesson} onWon={won} onHint={() => (hints.current += 1)} />;
}
