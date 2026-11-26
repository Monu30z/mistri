import { useEffect, useState } from 'react';
import { getMeta } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export default function Profile() {
  const { user, updateProfile } = useAuth();
  const toast = useToast();
  const isWorker = user.role === 'worker';
  const [professions, setProfessions] = useState([]);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({
    name: user.name, phone: user.phone || '', city: user.city || '',
    profession: user.profession || '', hourlyRate: user.hourlyRate ?? '', experienceYears: user.experienceYears ?? 0,
    skills: (user.skills || []).join(', '), bio: user.bio || '', available: user.available !== false,
  });

  useEffect(() => { getMeta().then((m) => setProfessions(m.professions)).catch(() => {}); }, []);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    const patch = { name: f.name, phone: f.phone, city: f.city };
    if (isWorker) Object.assign(patch, { profession: f.profession, hourlyRate: Number(f.hourlyRate), experienceYears: Number(f.experienceYears), skills: f.skills, bio: f.bio, available: f.available });
    try {
      await updateProfile(patch);
      toast('Profile saved', 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container narrow page">
      <h1>Your profile</h1>
      <form className="form card pad" onSubmit={save}>
        <p className="muted small">Signed in as {user.email}. Your email and phone are never shown on public pages.</p>
        <label className="field"><span>Full name</span><input required value={f.name} onChange={set('name')} /></label>
        <div className="row">
          <label className="field"><span>Phone</span><input type="tel" value={f.phone} onChange={set('phone')} /></label>
          <label className="field"><span>City</span><input required value={f.city} onChange={set('city')} /></label>
        </div>
        {isWorker && (
          <>
            <div className="row">
              <label className="field"><span>Your trade</span>
                <select value={f.profession} onChange={set('profession')}>{professions.map((p) => <option key={p}>{p}</option>)}</select>
              </label>
              <label className="field"><span>Rate per hour (₹)</span><input type="number" required min={50} max={10000} value={f.hourlyRate} onChange={set('hourlyRate')} /></label>
            </div>
            <label className="field"><span>Years of experience</span><input type="number" min={0} max={60} value={f.experienceYears} onChange={set('experienceYears')} /></label>
            <label className="field"><span>Skills</span><input value={f.skills} onChange={set('skills')} /><small>Separate with commas</small></label>
            <label className="field"><span>About you</span><textarea rows={4} maxLength={600} value={f.bio} onChange={set('bio')} /></label>
            <label className="switch">
              <input type="checkbox" checked={f.available} onChange={(e) => setF({ ...f, available: e.target.checked })} />
              <span>I am taking new jobs</span>
            </label>
          </>
        )}
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
      </form>
    </div>
  );
}
