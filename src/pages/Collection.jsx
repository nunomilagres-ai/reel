import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { formatDuration, formatTotal, plural } from '../lib/format';
import { ConfirmModal } from '../components/Modal';
import {
  BackIcon, DownIcon, ExternalIcon, GripIcon, PlayIcon, RefreshIcon, ShuffleIcon, TrashIcon, UpIcon,
} from '../components/Icons';

export default function Collection() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [c, setC] = useState(null);
  const [error, setError] = useState('');
  const [revalidating, setRevalidating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(() => api.collection(id).then(setC).catch(e => setError(e.message)), [id]);
  useEffect(() => { load(); }, [load]);

  if (error && !c) {
    return (
      <div>
        <Link to="/" className="text-muted text-sm hover:text-ink">← Coleções</Link>
        <p className="text-danger text-sm mt-4">{error}</p>
      </div>
    );
  }
  if (!c) return null;

  const playable = c.items.filter(v => v.status === 'ok' || v.status === 'login');
  const restricted = c.items.filter(v => v.status === 'login').length;
  const failed = c.items.length - playable.length;
  const total = playable.reduce((s, v) => s + (v.duration_ms || 0), 0);

  const setItems = (items) => setC(prev => ({ ...prev, items }));

  const move = async (from, to) => {
    if (to < 0 || to >= c.items.length || from === to) return;
    const items = [...c.items];
    const [moved] = items.splice(from, 1);
    items.splice(to, 0, moved);
    setItems(items);
    try {
      await api.reorder(c.id, items.map(v => v.item_id));
    } catch (e) {
      setError(e.message);
      load();
    }
  };

  const remove = async (item) => {
    setItems(c.items.filter(v => v.item_id !== item.item_id));
    try {
      await api.removeItem(c.id, item.item_id);
    } catch (e) {
      setError(e.message);
      load();
    }
  };

  const revalidate = async () => {
    setRevalidating(true);
    try {
      setC(await api.revalidate(c.id));
    } catch (e) {
      setError(e.message);
    }
    setRevalidating(false);
  };

  const rename = async (name) => {
    const clean = name.trim();
    if (!clean || clean === c.name) return;
    setC(prev => ({ ...prev, name: clean }));
    try { await api.renameCollection(c.id, clean); } catch (e) { setError(e.message); }
  };

  const destroy = async () => {
    await api.deleteCollection(c.id);
    navigate('/', { replace: true });
  };

  return (
    <div className="animate-fade-in">
      <Link to="/" className="inline-flex items-center gap-1 text-muted text-sm hover:text-ink mb-4">
        <BackIcon size={16} /> Coleções
      </Link>

      <header className="mb-6">
        <EditableTitle value={c.name} onSave={rename} />
        <p className="text-muted text-sm mt-1">
          {plural(playable.length, 'vídeo', 'vídeos')}
          {total > 0 && ` · ${formatTotal(total)}`}
          {restricted > 0 && <span> · 🔒 {restricted} exigem login no X</span>}
          {failed > 0 && <span className="text-danger"> · {failed} não {failed === 1 ? 'funciona' : 'funcionam'}</span>}
        </p>

        <div className="flex flex-wrap items-center gap-2 mt-4">
          <button disabled={!playable.length} onClick={() => navigate(`/c/${c.id}/play`)}
            className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-accent-solid hover:bg-accent-solid-hover text-on-accent text-sm font-semibold disabled:opacity-40">
            <PlayIcon size={16} /> Reproduzir
          </button>
          <button disabled={playable.length < 2} onClick={() => navigate(`/c/${c.id}/play?shuffle=1`)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-surface border border-line text-ink text-sm font-medium hover:bg-surface-2 disabled:opacity-40">
            <ShuffleIcon size={16} /> Aleatório
          </button>
          <div className="flex-1" />
          <button disabled={!c.items.length || revalidating} onClick={revalidate}
            title="Voltar a verificar se todos os vídeos ainda existem e funcionam"
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-muted hover:text-ink hover:bg-surface-2 text-sm disabled:opacity-40">
            <RefreshIcon size={16} className={revalidating ? 'animate-spin' : ''} />
            {revalidating ? 'A verificar…' : 'Verificar'}
          </button>
          <button onClick={() => setConfirmDelete(true)}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-muted hover:text-danger hover:bg-danger-soft text-sm">
            <TrashIcon size={16} /> Apagar
          </button>
        </div>
      </header>

      {error && <p className="text-danger text-sm mb-4">{error}</p>}

      <AddVideos collectionId={c.id} onAdded={load} />

      {c.items.length > 0 && (
        <ItemList items={c.items} collectionId={c.id} onMove={move} onRemove={remove} />
      )}

      {confirmDelete && (
        <ConfirmModal
          title="Apagar coleção?"
          message={`A coleção "${c.name}" e a sua lista de vídeos vão ser apagadas. Os posts no X não são afetados.`}
          onConfirm={destroy}
          onClose={() => setConfirmDelete(false)}
        />
      )}
    </div>
  );
}

function EditableTitle({ value, onSave }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  if (!editing) {
    return (
      <h1 onClick={() => { setDraft(value); setEditing(true); }} title="Clicar para mudar o nome"
        className="text-2xl font-bold text-ink cursor-text">
        {value}
      </h1>
    );
  }
  const finish = () => { setEditing(false); onSave(draft); };
  return (
    <input autoFocus value={draft} maxLength={120} onChange={e => setDraft(e.target.value)} onBlur={finish}
      onKeyDown={e => { if (e.key === 'Enter') finish(); if (e.key === 'Escape') setEditing(false); }}
      className="w-full text-2xl font-bold text-ink bg-transparent border-b border-accent focus:outline-none" />
  );
}

/** Colar links → o validador verifica cada um → só os que funcionam entram. */
function AddVideos({ collectionId, onAdded }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState(null);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    const urls = text.split(/\s+/).filter(Boolean);
    if (!urls.length) return;
    setBusy(true);
    setError('');
    try {
      const { results } = await api.addItems(collectionId, urls);
      setResults(results);
      // Ficam na caixa só os links que falharam, para se poder corrigir.
      setText(results.filter(r => !r.ok).map(r => r.input).join('\n'));
      if (results.some(r => r.added)) onAdded();
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  };

  const count = text.split(/\s+/).filter(Boolean).length;

  return (
    <section className="bg-surface border border-line rounded-xl p-4 mb-6">
      <form onSubmit={submit}>
        <label htmlFor="add-links" className="block text-ink text-sm font-medium mb-2">Adicionar vídeos</label>
        <textarea id="add-links" value={text} onChange={e => setText(e.target.value)} rows={3}
          placeholder={'Cola aqui um ou mais links de posts do X, um por linha\nhttps://x.com/…/status/…'}
          className="w-full px-3 py-2.5 rounded-lg bg-surface-2 border border-line text-ink text-sm placeholder:text-faint focus:outline-none focus:border-accent resize-y" />
        <div className="flex items-center justify-between gap-3 mt-3">
          <p className="text-muted text-xs">Cada link é verificado: só entram os vídeos que vão correr sozinhos.</p>
          <button type="submit" disabled={busy || !count}
            className="px-4 py-2 rounded-lg bg-accent-solid hover:bg-accent-solid-hover text-on-accent text-sm font-semibold shrink-0 disabled:opacity-40">
            {busy ? 'A verificar…' : count > 1 ? `Verificar e adicionar ${count}` : 'Verificar e adicionar'}
          </button>
        </div>
      </form>
      {error && <p className="text-danger text-sm mt-3">{error}</p>}
      {results && <ValidationResults results={results} onDismiss={() => setResults(null)} />}
    </section>
  );
}

function ValidationResults({ results, onDismiss }) {
  const added = results.filter(r => r.added).length;
  return (
    <div className="mt-4 border-t border-line pt-4">
      <div className="flex items-center justify-between mb-2">
        <p className="text-ink text-sm font-medium">
          {added > 0 ? `${plural(added, 'vídeo adicionado', 'vídeos adicionados')}` : 'Nenhum vídeo adicionado'}
          {results.length - added > 0 && <span className="text-muted font-normal"> · {results.length - added} de fora</span>}
        </p>
        <button onClick={onDismiss} className="text-muted text-xs hover:text-ink">Fechar</button>
      </div>
      <ul className="flex flex-col gap-1.5">
        {results.map((r, i) => (
          <li key={i} className={`flex items-start gap-2 text-sm rounded-lg px-3 py-2 border ${
            r.added ? 'bg-ok-soft border-ok-line' : r.duplicate ? 'bg-surface-2 border-line' : 'bg-danger-soft border-danger-line'}`}>
            <span aria-hidden="true">{r.restricted ? '🔒' : r.added ? '✅' : r.duplicate ? '↺' : '❌'}</span>
            <div className="min-w-0">
              <p className="text-ink truncate">
                {r.meta?.author_name ? `${r.meta.author_name} — ${r.meta.text || 'vídeo'}` : r.input}
              </p>
              {r.restricted && <p className="text-muted">Entrou na coleção: exige login no X, toca na janela do X com a extensão.</p>}
              {!r.added && <p className={r.duplicate ? 'text-muted' : 'text-danger'}>{r.reason}</p>}
              {!r.added && !r.duplicate && r.post_url && (
                <a href={r.post_url} target="_blank" rel="noreferrer"
                  className="inline-flex items-center gap-1 mt-1 text-accent hover:underline">
                  Abrir no X <ExternalIcon size={13} />
                </a>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ItemList({ items, collectionId, onMove, onRemove }) {
  const navigate = useNavigate();
  const [dragFrom, setDragFrom] = useState(null);
  const [dragOver, setDragOver] = useState(null);

  return (
    <ol className="flex flex-col gap-2">
      {items.map((v, i) => {
        const ok = v.status === 'ok';
        const login = v.status === 'login';
        return (
          <li key={v.item_id}
            draggable
            onDragStart={(e) => { setDragFrom(i); e.dataTransfer.effectAllowed = 'move'; }}
            onDragOver={(e) => { e.preventDefault(); setDragOver(i); }}
            onDragEnd={() => { setDragFrom(null); setDragOver(null); }}
            onDrop={(e) => { e.preventDefault(); if (dragFrom !== null) onMove(dragFrom, i); setDragFrom(null); setDragOver(null); }}
            className={`group flex items-center gap-2 sm:gap-3 bg-surface border rounded-xl p-2 pr-3 transition-colors ${
              dragOver === i && dragFrom !== i ? 'border-accent' : 'border-line'} ${dragFrom === i ? 'opacity-50' : ''}`}
          >
            <span className="hidden sm:flex text-faint cursor-grab active:cursor-grabbing" aria-hidden="true">
              <GripIcon size={16} />
            </span>

            <button disabled={!ok && !login} onClick={() => navigate(`/c/${collectionId}/play?start=${v.item_id}`)}
              aria-label="Reproduzir a partir daqui"
              className="relative w-24 sm:w-36 aspect-video rounded-lg overflow-hidden bg-surface-2 shrink-0 disabled:cursor-not-allowed">
              {login && <span className="absolute inset-0 flex items-center justify-center text-2xl" aria-hidden="true">🔒</span>}
              {v.thumbnail_url && <img src={v.thumbnail_url} alt="" loading="lazy"
                className={`w-full h-full object-cover ${ok ? '' : 'opacity-40 grayscale'}`} />}
              {(ok || login) && (
                <span className="absolute inset-0 flex items-center justify-center bg-stage-scrim text-stage-ink opacity-0 group-hover:opacity-100 transition-opacity">
                  <PlayIcon size={22} />
                </span>
              )}
              {v.duration_ms > 0 && (
                <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-stage-scrim text-stage-ink text-[11px] font-medium">
                  {formatDuration(v.duration_ms)}
                </span>
              )}
            </button>

            <div className="min-w-0 flex-1">
              <p className="text-ink text-sm font-medium truncate">
                {v.author_name || (v.author_handle ? '' : 'Post do X')}
                {v.author_handle && <span className="text-muted font-normal"> @{v.author_handle}</span>}
              </p>
              {v.text && <p className="text-muted text-sm line-clamp-2">{v.text}</p>}
              {login && <p className="text-muted text-xs mt-1">🔒 Exige login no X: toca na janela do X, com a extensão do Reel.</p>}
              {!ok && !login && <p className="text-danger text-xs mt-1">❌ {v.status_reason || 'Este vídeo deixou de funcionar.'}</p>}
            </div>

            <div className="flex items-center gap-0.5 shrink-0">
              <a href={v.url} target="_blank" rel="noreferrer" aria-label="Abrir o post no X"
                className={`${ok ? 'hidden sm:block' : ''} p-1.5 sm:p-2 rounded-lg text-muted hover:text-ink hover:bg-surface-2`}><ExternalIcon size={16} /></a>
              <button onClick={() => onMove(i, i - 1)} disabled={i === 0} aria-label="Subir"
                className="p-1.5 sm:p-2 rounded-lg text-muted hover:text-ink hover:bg-surface-2 disabled:opacity-30"><UpIcon size={16} /></button>
              <button onClick={() => onMove(i, i + 1)} disabled={i === items.length - 1} aria-label="Descer"
                className="p-1.5 sm:p-2 rounded-lg text-muted hover:text-ink hover:bg-surface-2 disabled:opacity-30"><DownIcon size={16} /></button>
              <button onClick={() => onRemove(v)} aria-label="Tirar da coleção"
                className="p-1.5 sm:p-2 rounded-lg text-muted hover:text-danger hover:bg-danger-soft"><TrashIcon size={16} /></button>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
