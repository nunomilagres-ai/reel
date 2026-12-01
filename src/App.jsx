import { BrowserRouter, Routes, Route, Navigate, Link } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/AuthContext';
import Login from './pages/Login';
import Collections from './pages/Collections';
import Collection from './pages/Collection';
import Player from './pages/Player';
import { PlayIcon } from './components/Icons';

function Nav() {
  const { user, logout } = useAuth();
  return (
    <nav className="sticky top-0 z-40 border-b border-line bg-bg-blur backdrop-blur-md">
      <div className="max-w-5xl mx-auto px-4 h-14 flex items-center gap-4">
        <Link to="/" className="flex items-center gap-2 text-ink font-semibold">
          <span className="w-7 h-7 rounded-lg bg-accent-solid text-on-accent flex items-center justify-center">
            <PlayIcon size={14} />
          </span>
          Reel
        </Link>
        <div className="flex-1" />
        {user && (
          <button onClick={logout} className="text-sm text-muted hover:text-ink">
            Sair
          </button>
        )}
      </div>
    </nav>
  );
}

function Protected({ children, bare = false }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (bare) return children;
  return (
    <div className="min-h-screen bg-bg">
      <Nav />
      <main className="max-w-5xl mx-auto px-4 py-6">{children}</main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<Protected><Collections /></Protected>} />
          <Route path="/c/:id" element={<Protected><Collection /></Protected>} />
          {/* O leitor ocupa o ecrã todo, sem barra de navegação. */}
          <Route path="/c/:id/play" element={<Protected bare><Player /></Protected>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
