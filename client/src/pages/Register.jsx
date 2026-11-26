import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { getMeta } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function Register() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  const [role, setRole] = useState(sp.get('role') === 'worker' ? 'worker' : 'customer');
  const [professions, setProfessions] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ name: '', email: '', password: '', phone: '', city: '', profession: '', hourlyRate: '', experienceYears: '', skills: '', bio: '' });

  useEffect(() => { getMeta().then((m) => setProfessions(m.professions)).catch(() => {}); }, []);
  if (user) return <Navigate to="/dashboard" replace />;

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const body = { name: f.name, email: f.email, password: f.password, city: f.city, role };
    if (f.phone) body.phone = f.phone;
    if (role === 'worker') {
      Object.assign(body, { profession: f.profession || undefined, hourlyRate: f.hourlyRate ? Number(f.hourlyRate) : undefined, skills: f.skills, bio: f.bio });
      if (f.experienceYears !== '') body.experienceYears = Number(f.experienceYears);
    }
    try {
      await register(body);
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container narrow page">
      <h1>Create your account</h1>
      <div className="segmented" role="group" aria-label="I want to">
        <button type="button" aria-pressed={role === 'customer'} onClick={() => setRole('customer')}>Hire a worker</button>
        <button type="button" aria-pressed={role === 'worker'} onClick={() => setRole('worker')}>Find work</button>
      </div>

      <form className="form card pad" onSubmit={submit}>
        {error && <p className="alert alert-error" role="alert">{error}</p>}
        <label className="field"><span>Full name</span><input required value={f.name} onChange={set('name')} autoComplete="name" /></label>
        <div className="row">
          <label className="field"><span>Email</span><input type="email" required value={f.email} onChange={set('email')} autoComplete="email" /></label>
          <label className="field"><span>Phone (optional)</span><input type="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" /></label>
        </div>
        <div className="row">
          <label className="field"><span>Password</span><input type="password" required minLength={8} value={f.password} onChange={set('password')} autoComplete="new-password" /><small>At least 8 characters</small></label>
          <label className="field"><span>City</span><input required value={f.city} onChange={set('city')} autoComplete="address-level2" /></label>
        </div>

        {role === 'worker' && (
          <>
            <div className="row">
              <label className="field"><span>Your trade</span>
                <select required value={f.profession} onChange={set('profession')}>
                  <option value="">Choose…</option>
                  {professions.map((p) => <option key={p}>{p}</option>)}
                </select>
              </label>
              <label className="field"><span>Rate per hour (₹)</span><input type="number" required min={50} max={10000} value={f.hourlyRate} onChange={set('hourlyRate')} /></label>
            </div>
            <label className="field"><span>Years of experience</span><input type="number" min={0} max={60} value={f.experienceYears} onChange={set('experienceYears')} /></label>
            <label className="field"><span>Skills</span><input value={f.skills} onChange={set('skills')} placeholder="Leak repair, Geyser, Bathroom fitting" /><small>Separate with commas</small></label>
            <label className="field"><span>About you</span><textarea rows={3} maxLength={600} value={f.bio} onChange={set('bio')} placeholder="Tell customers what you do best" /></label>
          </>
        )}

        <button className="btn btn-primary block" disabled={busy}>{busy ? 'Creating account…' : role === 'worker' ? 'Create worker profile' : 'Create account'}</button>
        <p className="muted small">Already have an account? <Link to="/login" className="text-link">Sign in</Link></p>
      </form>
    </div>
  );
}
