// Pequeno cliente da API: devolve o JSON ou lança um Error com a mensagem do servidor.
async function request(method, path, body) {
  const r = await fetch(path, {
    method,
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 401) {
    window.location.href = '/login';
    throw new Error('Sessão terminada');
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Erro ${r.status}`);
  return data;
}

export const api = {
  collections: () => request('GET', '/api/collections'),
  createCollection: (name) => request('POST', '/api/collections', { name }),
  collection: (id) => request('GET', `/api/collections/${id}`),
  renameCollection: (id, name) => request('PATCH', `/api/collections/${id}`, { name }),
  deleteCollection: (id) => request('DELETE', `/api/collections/${id}`),
  addItems: (id, urls) => request('POST', `/api/collections/${id}/items`, { urls }),
  removeItem: (id, itemId) => request('DELETE', `/api/collections/${id}/items/${itemId}`),
  reorder: (id, itemIds) => request('PUT', `/api/collections/${id}/order`, { item_ids: itemIds }),
  revalidate: (id) => request('POST', `/api/collections/${id}/revalidate`),
  validate: (urls) => request('POST', '/api/validate', { urls }),
  stream: (videoId) => request('GET', `/api/videos/${videoId}/stream`),
};
