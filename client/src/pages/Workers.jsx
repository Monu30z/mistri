import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, getMeta } from '../api/client.js';
import WorkerCard from '../components/WorkerCard.jsx';

const SORTS = [
  ['rating', 'Best rated'],
  ['price_asc', 'Price: low to high'],
  ['price_desc', 'Price: high to low'],
  ['experience', 'Most experienced'],
];

export default function Workers() {
  const [sp, setSp] = useSearchParams();
  const get = (k, d = '') => sp.get(k) ?? d;
  const [text, setText] = useState({ q: get('q'), city: get('city') });
  const [professions, setProfessions] = useState([]);
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { getMeta().then((m) => setProfessions(m.professions)).catch(() => {}); }, []);

  const setParam = useCallback((patch) => {
    const next = new URLSearchParams(sp);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setSp(next, { replace: true });
  }, [sp, setSp]);

  // Text boxes update the URL after a short pause so we do not search on every keystroke
  useEffect(() => {
    const t = setTimeout(() => {
      if (text.q !== get('q') || text.city !== get('city')) setParam({ q: text.q.trim(), city: text.city.trim() });
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const query = sp.toString();
  useEffect(() => {
    let stale = false;
    setLoading(true);
    setError('');
    api('/workers', { params: { q: get('q'), profession: get('profession'), city: get('city'), minRating: get('minRating'), sort: get('sort', 'rating'), page: 1, limit: 12 } })
      .then((d) => { if (!stale) { setItems(d.items); setMeta({ page: 1, pages: d.pages, total: d.total }); } })
      .catch((e) => !stale && setError(e.message))
      .finally(() => !stale && setLoading(false));
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const loadMore = async () => {
    setMore(true);
    try {
      const page = meta.page + 1;
      const d = await api('/workers', { params: { q: get('q'), profession: get('profession'), city: get('city'), minRating: get('minRating'), sort: get('sort', 'rating'), page, limit: 12 } });
      setItems((prev) => [...prev, ...d.items]);
      setMeta({ page, pages: d.pages, total: d.total });
    } catch (e) { setError(e.message); } finally { setMore(false); }
  };

  const clear = () => { setText({ q: '', city: '' }); setSp({}, { replace: true }); };
  const filtered = ['q', 'profession', 'city', 'minRating'].some((k) => get(k));

  return (
    <div className="container page">
      <h1>Find a worker</h1>
      <form className="filters" onSubmit={(e) => e.preventDefault()} role="search">
        <label className="field"><span>Search</span>
          <input type="search" value={text.q} onChange={(e) => setText({ ...text, q: e.target.value })} placeholder="Name or skill, e.g. geyser" />
        </label>
        <label className="field"><span>Trade</span>
          <select value={get('profession')} onChange={(e) => setParam({ profession: e.target.value })}>
            <option value="">All trades</option>
            {professions.map((p) => <option key={p}>{p}</option>)}
          </select>
        </label>
        <label className="field"><span>City</span>
          <input value={text.city} onChange={(e) => setText({ ...text, city: e.target.value })} placeholder="Any city" />
        </label>
        <label className="field"><span>Rating</span>
          <select value={get('minRating')} onChange={(e) => setParam({ minRating: e.target.value })}>
            <option value="">Any rating</option><option value="4.5">4.5 and up</option><option value="4">4 and up</option><option value="3">3 and up</option>
          </select>
        </label>
        <label className="field"><span>Sort by</span>
          <select value={get('sort', 'rating')} onChange={(e) => setParam({ sort: e.target.value === 'rating' ? '' : e.target.value })}>
            {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      </form>

      <p className="result-count" aria-live="polite">
        {loading ? 'Searching…' : `${meta.total} worker${meta.total === 1 ? '' : 's'} found`}
        {filtered && <button className="text-link" onClick={clear}>Clear filters</button>}
      </p>

      {error && <p className="alert alert-error" role="alert">{error}</p>}
      <div className="grid-workers">
        {loading
          ? Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton card-skeleton" />)
          : items.map((w) => <WorkerCard key={w._id} worker={w} />)}
      </div>

      {!loading && !items.length && !error && (
        <div className="empty">
          <h2>No workers match these filters</h2>
          <p>Try a different city, remove the rating filter or search for a broader skill.</p>
          <button className="btn btn-primary" onClick={clear}>Clear filters</button>
        </div>
      )}
      {meta.page < meta.pages && (
        <div className="center"><button className="btn btn-ghost" onClick={loadMore} disabled={more}>{more ? 'Loading…' : 'Show more workers'}</button></div>
      )}
    </div>
  );
}
