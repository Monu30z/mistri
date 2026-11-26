import { Link } from 'react-router-dom';
import Avatar from './Avatar.jsx';
import { Stars } from './Stars.jsx';
import { EMOJI, inr } from '../lib/format.js';

export default function WorkerCard({ worker: w }) {
  return (
    <Link to={`/workers/${w._id}`} className="worker-card card">
      <Avatar name={w.name} />
      <div className="wc-body">
        <h3>{w.name}</h3>
        <p className="wc-role">
          {EMOJI[w.profession]} {w.profession} in {w.city}
        </p>
        <p className="wc-meta">
          <Stars value={w.ratingAvg} size={15} />
          <span>{w.ratingCount ? `${w.ratingAvg.toFixed(1)} (${w.ratingCount})` : 'New on Mistri'}</span>
        </p>
      </div>
      <div className="wc-price">
        <strong>{inr(w.hourlyRate)}</strong>
        <span>per hour</span>
        <span className={`avail ${w.available ? 'on' : ''}`}>{w.available ? 'Available' : 'Busy'}</span>
      </div>
    </Link>
  );
}
