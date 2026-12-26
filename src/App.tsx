import { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import HomePage from './components/HomePage';
import GameIntroPage from './components/GameIntroPage';
import StagePlayPage from './components/StagePlayPage';
import NotFound from './components/NotFound';
import ParentPage from './components/ParentPage';

const MakePage = lazy(() => import('./games/coding/StudioPage').then((m) => ({ default: m.MakePage })));
const PlayPage = lazy(() => import('./games/coding/StudioPage').then((m) => ({ default: m.PlayPage })));
const loading = <div className="flex h-dvh items-center justify-center font-display text-2xl text-slate-300">Loading…</div>;

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/parent" element={<ParentPage />} />
      <Route path="/coding/make/:id" element={<Suspense fallback={loading}><MakePage /></Suspense>} />
      <Route path="/coding/play/:id" element={<Suspense fallback={loading}><PlayPage /></Suspense>} />
      <Route path="/:gameId" element={<GameIntroPage />} />
      <Route path="/:gameId/stage/:stage" element={<StagePlayPage />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
