import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import Modal from '../components/Modal.jsx';
import { StarInput } from '../components/Stars.jsx';
import { dateTime, inr } from '../lib/format.js';
import { payForBooking } from '../lib/razorpay.js';

const FILTERS = [['all', 'All'], ['active', 'Active'], ['completed', 'Completed'], ['closed', 'Declined or cancelled']];
const groupOf = (s) => (['pending', 'accepted', 'paid'].includes(s) ? 'active' : s === 'completed' ? 'completed' : 'closed');

const LABEL = {
  customer: { pending: 'Waiting for the worker', accepted: 'Accepted. Payment due', paid: 'Paid. Work booked', completed: 'Completed', rejected: 'Declined', cancelled: 'Cancelled' },
  worker: { pending: 'New request', accepted: 'Waiting for payment', paid: 'Paid. Ready to start', completed: 'Completed', rejected: 'You declined', cancelled: 'Cancelled by customer' },
};

export default function Dashboard() {
  const { user } = useAuth();
  const { socket } = useSocket();
  const toast = useToast();
  const isWorker = user.role === 'worker';
  const [bookings, setBookings] = useState(null);
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState(null);
  const [reviewing, setReviewing] = useState(null);
  const [review, setReview] = useState({ rating: 0, comment: '' });

  const load = useCallback(() => api('/bookings/mine').then((d) => setBookings(d.bookings)).catch((e) => toast(e.message, 'error')), [toast]);
  useEffect(() => { load(); }, [load]);

  // Live: when the other person accepts, pays, cancels or reviews, refresh without a page reload
  useEffect(() => {
    if (!socket) return undefined;
    socket.on('booking:update', load);
    return () => socket.off('booking:update', load);
  }, [socket, load]);

  const run = async (id, fn, okMessage) => {
    setBusy(id);
    try {
      const result = await fn();
      const msg = typeof okMessage === 'function' ? okMessage(result) : okMessage;
      if (msg) toast(msg, 'success');
      await load();
      return true;
    } catch (e) {
      toast(e.message, 'error');
      return false;
    } finally {
      setBusy(null);
    }
  };

  const act = (b, action, msg) => run(b._id, () => api(`/bookings/${b._id}/status`, { method: 'PATCH', body: { action } }), msg);
  const pay = (b) => run(b._id, () => payForBooking(b), (r) => r.booking.payment?.mock ? 'Demo payment recorded. Add Razorpay keys to take real payments.' : 'Payment received. The worker has been told.');

  const submitReview = async (e) => {
    e.preventDefault();
    if (!review.rating) return toast('Choose a star rating first', 'error');
    const ok = await run(reviewing._id, () => api('/reviews', { method: 'POST', body: { bookingId: reviewing._id, ...review } }), 'Thanks for your review');
    if (ok) {
      setReviewing(null);
      setReview({ rating: 0, comment: '' });
    }
  };

  const list = (bookings || []).filter((b) => filter === 'all' || groupOf(b.status) === filter);
  const active = (bookings || []).filter((b) => groupOf(b.status) === 'active').length;

  return (
    <div className="container page">
      <h1>{isWorker ? 'Job requests' : 'My jobs'}</h1>
      <p className="muted">
        {isWorker ? `${active} active job${active === 1 ? '' : 's'}.` : `${active} active job${active === 1 ? '' : 's'}.`}{' '}
        {!isWorker && <Link className="text-link" to="/workers">Find another worker</Link>}
        {isWorker && !user.available && <>You are marked busy, so new requests are paused. <Link className="text-link" to="/profile">Change this</Link></>}
      </p>

      <div className="tabs" role="tablist" aria-label="Filter jobs">
        {FILTERS.map(([v, l]) => (
          <button key={v} role="tab" aria-selected={filter === v} className={filter === v ? 'on' : ''} onClick={() => setFilter(v)}>{l}</button>
        ))}
      </div>

      {!bookings && <div className="skeleton card-skeleton tall" />}
      {bookings && !list.length && (
        <div className="empty">
          <h2>{filter === 'all' ? 'No jobs yet' : 'Nothing here'}</h2>
          <p>{isWorker ? 'Customers will send requests to your profile. Keep your rate and availability up to date.' : 'Find a worker, describe the job and send your first request.'}</p>
          {!isWorker && <Link className="btn btn-primary" to="/workers">Find a worker</Link>}
        </div>
      )}

      <div className="tickets">
        {list.map((b) => {
          const other = isWorker ? b.customer : b.worker;
          const loading = busy === b._id;
          return (
            <article key={b._id} className={`ticket st-${b.status}`}>
              <div className="ticket-main">
                <div className="ticket-top">
                  <span className="ticket-id">Job #{b._id.slice(-6).toUpperCase()}</span>
                  <span className={`pill pill-${b.status}`}>{LABEL[user.role][b.status]}</span>
                </div>
                <h3>{b.title}</h3>
                <p className="ticket-party">
                  {isWorker ? 'Customer' : b.worker?.profession}: {other?.name || 'Account removed'}
                </p>
                <dl className="ticket-facts">
                  <div><dt>When</dt><dd>{dateTime(b.scheduledAt)}</dd></div>
                  <div><dt>Where</dt><dd>{b.address}</dd></div>
                  <div><dt>Booked</dt><dd>{b.hours} h at {inr(b.rate)} per hour</dd></div>
                </dl>
                {b.description && <p className="ticket-note">{b.description}</p>}
              </div>
              <div className="ticket-side">
                <p className="ticket-amount"><span>Total</span><strong>{inr(b.amount)}</strong></p>
                <div className="ticket-actions">
                  {isWorker && b.status === 'pending' && (<>
                    <button className="btn btn-primary btn-sm" disabled={loading} onClick={() => act(b, 'accept', 'Request accepted. The customer can now pay.')}>Accept</button>
                    <button className="btn btn-ghost btn-sm" disabled={loading} onClick={() => act(b, 'reject', 'Request declined')}>Decline</button>
                  </>)}
                  {isWorker && b.status === 'paid' && <button className="btn btn-primary btn-sm" disabled={loading} onClick={() => act(b, 'complete', 'Job marked as done')}>Mark job as done</button>}
                  {!isWorker && b.status === 'accepted' && <button className="btn btn-primary btn-sm" disabled={loading} onClick={() => pay(b)}>{loading ? 'Opening…' : `Pay ${inr(b.amount)}`}</button>}
                  {!isWorker && ['pending', 'accepted'].includes(b.status) && <button className="btn btn-ghost btn-sm" disabled={loading} onClick={() => act(b, 'cancel', 'Job request cancelled')}>Cancel</button>}
                  {!isWorker && b.status === 'completed' && !b.reviewed && <button className="btn btn-accent btn-sm" onClick={() => setReviewing(b)}>Rate this job</button>}
                  {!isWorker && b.reviewed && <span className="muted small">You reviewed this job</span>}
                  {other && !['rejected', 'cancelled'].includes(b.status) && <Link className="btn btn-ghost btn-sm" to={`/chat/${other._id}`}>Message</Link>}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {reviewing && (
        <Modal title={`Rate ${reviewing.worker?.name || 'this worker'}`} onClose={() => setReviewing(null)}>
          <form className="form" onSubmit={submitReview}>
            <StarInput value={review.rating} onChange={(rating) => setReview({ ...review, rating })} />
            <label className="field"><span>Your review (optional)</span>
              <textarea rows={4} maxLength={600} value={review.comment} onChange={(e) => setReview({ ...review, comment: e.target.value })} placeholder="Was the worker on time? Was the work clean?" />
            </label>
            <div className="row-end">
              <button type="button" className="btn btn-ghost" onClick={() => setReviewing(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={busy === reviewing._id}>Post review</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
