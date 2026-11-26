import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import Avatar from '../components/Avatar.jsx';
import { Stars } from '../components/Stars.jsx';
import { EMOJI, inr, minSchedule } from '../lib/format.js';

export default function WorkerDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', address: '', scheduledAt: '', hours: 2 });

  useEffect(() => {
    setData(null);
    api(`/workers/${id}`).then(setData).catch((e) => setError(e.message));
  }, [id]);

  if (error) return <div className="container narrow empty"><h1>{error}</h1><Link className="btn btn-primary" to="/workers">Back to all workers</Link></div>;
  if (!data) return <div className="container page"><div className="skeleton detail-skeleton" /></div>;

  const { worker: w, reviews } = data;
  const total = Math.round(w.hourlyRate * (Number(form.hours) || 0));
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const book = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api('/bookings', { method: 'POST', body: { workerId: w._id, ...form, hours: Number(form.hours), scheduledAt: new Date(form.scheduledAt).toISOString() } });
      toast(`Request sent to ${w.name}. You can pay once they accept.`, 'success');
      navigate('/dashboard');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const canBook = user?.role === 'customer';

  return (
    <div className="container page detail">
      <div className="detail-main">
        <header className="detail-head">
          <Avatar name={w.name} size={88} />
          <div>
            <h1>{w.name}</h1>
            <p className="wc-role">{EMOJI[w.profession]} {w.profession} in {w.city}</p>
            <p className="wc-meta">
              <Stars value={w.ratingAvg} size={18} />
              <span>{w.ratingCount ? `${w.ratingAvg.toFixed(1)} from ${w.ratingCount} review${w.ratingCount > 1 ? 's' : ''}` : 'No reviews yet'}</span>
            </p>
          </div>
        </header>

        <dl className="facts">
          <div><dt>Rate</dt><dd>{inr(w.hourlyRate)} per hour</dd></div>
          <div><dt>Experience</dt><dd>{w.experienceYears} year{w.experienceYears === 1 ? '' : 's'}</dd></div>
          <div><dt>Jobs done</dt><dd>{w.jobsDone}</dd></div>
          <div><dt>Status</dt><dd className={`avail ${w.available ? 'on' : ''}`}>{w.available ? 'Taking new jobs' : 'Busy right now'}</dd></div>
        </dl>

        {w.bio && (<section><h2>About</h2><p className="prose">{w.bio}</p></section>)}
        {!!w.skills?.length && (<section><h2>Skills</h2><ul className="chips">{w.skills.map((s) => <li key={s}>{s}</li>)}</ul></section>)}

        <section>
          <h2>Reviews</h2>
          {!reviews.length && <p className="muted">No reviews yet. Reviews appear after a customer finishes a job with {w.name.split(' ')[0]}.</p>}
          <ul className="reviews">
            {reviews.map((r) => (
              <li key={r._id}>
                <div className="review-top"><Stars value={r.rating} size={15} /><strong>{r.customer?.name || 'Customer'}</strong><time dateTime={r.createdAt}>{new Date(r.createdAt).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</time></div>
                {r.comment && <p>{r.comment}</p>}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <aside className="book card" aria-label="Book this worker">
        <h2>Book {w.name.split(' ')[0]}</h2>
        {!user && (
          <>
            <p>Sign in as a customer to send a job request and chat with {w.name.split(' ')[0]}.</p>
            <Link className="btn btn-primary block" to="/login" state={{ from: location }}>Sign in to book</Link>
            <p className="muted small">New here? <Link to="/register" className="text-link">Create a free account</Link></p>
          </>
        )}
        {user && !canBook && <p>You are signed in as a worker. Use a customer account to hire someone.</p>}
        {canBook && (
          <form onSubmit={book} className="form">
            <label className="field"><span>What needs to be done?</span>
              <input required minLength={3} maxLength={100} value={form.title} onChange={set('title')} placeholder="e.g. Fix bathroom tap leak" />
            </label>
            <label className="field"><span>Details (optional)</span>
              <textarea rows={3} maxLength={1000} value={form.description} onChange={set('description')} placeholder="Anything the worker should know" />
            </label>
            <label className="field"><span>Address</span>
              <input required minLength={5} maxLength={250} value={form.address} onChange={set('address')} autoComplete="street-address" />
            </label>
            <div className="row">
              <label className="field"><span>Date and time</span>
                <input type="datetime-local" required min={minSchedule()} value={form.scheduledAt} onChange={set('scheduledAt')} />
              </label>
              <label className="field"><span>Hours</span>
                <input type="number" required min={1} max={24} step={0.5} value={form.hours} onChange={set('hours')} />
              </label>
            </div>
            <p className="total"><span>Estimated total</span><strong>{inr(total)}</strong></p>
            <button className="btn btn-primary block" disabled={busy || !w.available}>{busy ? 'Sending…' : w.available ? 'Send job request' : 'Not available now'}</button>
            <p className="muted small">You pay only after {w.name.split(' ')[0]} accepts.</p>
          </form>
        )}
        {user && user.role !== w.role && <Link className="btn btn-ghost block" to={`/chat/${w._id}`}>Message {w.name.split(' ')[0]}</Link>}
      </aside>
    </div>
  );
}
