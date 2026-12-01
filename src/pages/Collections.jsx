import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { formatTotal, plural } from '../lib/format';
import Modal from '../components/Modal';
import { PlayIcon, PlusIcon } from '../components/Icons';

export default function Collections() {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    api.collections().then(setList).catch(e => setError(e.message));
  }, []);

  return (
    <div className="animate-fade-in">
      <header className="flex items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-ink">Coleções</h1>
          <p className="text-muted text-sm mt-1">Vídeos do X, uns a seguir aos outros, sem interrupções.</p>
        </div>
        <button onClick={() => setCreating(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-accent-solid hover:bg-accent-solid-hover text-on-accent text-sm font-semibold shrink-0">
          <PlusIcon size={16} /> Nova coleção
        </button>
      </header>

      {error && <p className="text-danger text-sm mb-4">{error}</p>}

      {list && list.length === 0 && (
        <div className="border border-dashed border-line rounded-xl px-6 py-14 text-center">
          <p className="text-ink font-medium mb-1">Ainda não há coleções</p>
          <p className="text-muted text-sm mb-5">Cria uma e cola lá os links dos vídeos do X que queres ver seguidos.</p>
          <button onClick={() => setCreating(true)}
            className="px-4 py-2.5 rounded-lg bg-accent-solid hover:bg-accent-solid-hover text-on-accent text-sm font-semibold">
            Criar a primeira coleção
          </button>
        </div>
      )}

      {list && list.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {list.map(c => <CollectionCard key={c.id} c={c} />)}
        </div>
      )}

      {creating && (
        <NewCollectionModal
          onClose={() => setCreating(false)}
          onCreated={(c) => navigate(`/c/${c.id}`)}
        />
      )}
    </div>
  );
}

function CollectionCard({ c }) {
  const meta = [plural(c.count, 'vídeo', 'vídeos'), formatTotal(c.duration_ms)].filter(Boolean).join(' · ');
  return (
    <div className="relative bg-surface border border-line rounded-xl overflow-hidden hover:border-accent transition-colors">
      <Link to={`/c/${c.id}`} className="block">
        <div className="aspect-video bg-surface-2">
          {c.cover_url && <img src={c.cover_url} alt="" className="w-full h-full object-cover" loading="lazy" />}
        </div>
        <div className="p-4 pr-16">
          <h2 className="text-ink font-semibold truncate">{c.name}</h2>
          <p className="text-muted text-sm mt-0.5">{meta}</p>
        </div>
      </Link>
      {c.playable > 0 && (
        <Link to={`/c/${c.id}/play`} aria-label={`Reproduzir ${c.name}`}
          className="absolute right-4 bottom-4 w-11 h-11 rounded-full bg-accent-solid hover:bg-accent-solid-hover text-on-accent flex items-center justify-center">
          <PlayIcon size={18} />
        </Link>
      )}
    </div>
  );
}

function NewCollectionModal({ onClose, onCreated }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      onCreated(await api.createCollection(name));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Modal title="Nova coleção" onClose={onClose}>
      <form onSubmit={submit}>
        <input autoFocus value={name} onChange={e => setName(e.target.value)} maxLength={120}
          placeholder="Ex.: Música para trabalhar"
          className="w-full px-3 py-2.5 rounded-lg bg-surface-2 border border-line text-ink text-sm placeholder:text-faint focus:outline-none focus:border-accent" />
        {error && <p className="text-danger text-sm mt-2">{error}</p>}
        <div className="flex justify-end gap-2 mt-5">
          <button type="button" onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-medium text-ink bg-surface-2 hover:bg-line">Cancelar</button>
          <button type="submit" disabled={busy || !name.trim()}
            className="px-4 py-2 rounded-lg text-sm font-semibold bg-accent-solid hover:bg-accent-solid-hover text-on-accent disabled:opacity-50">
            Criar
          </button>
        </div>
      </form>
    </Modal>
  );
}
