import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, getMeta } from '../api/client.js';
import WorkerCard from '../components/WorkerCard.jsx';
import { EMOJI } from '../lib/format.js';
import { gsap, useMotion } from '../lib/motion.js';

// Three.js is heavy, so it loads after the first paint instead of blocking it
const Hero3D = lazy(() => import('../components/Hero3D.jsx'));

const STEPS = [
  { t: 'Search', d: 'Pick the kind of work and your city. Compare ratings, hourly rates and experience.' },
  { t: 'Book', d: 'Describe the job, choose a time and send the request. The price is shown before you send.' },
  { t: 'Pay and chat', d: 'Once the worker accepts, pay securely online and talk to them in live chat.' },
  { t: 'Review', d: 'When the work is done, rate it. Only customers with a finished job can review.' },
];

const TRUST = [
  ['You see the price first', 'Total = hourly rate × hours. It is calculated on our server, so it cannot be changed mid-way.'],
  ['Pay after the worker says yes', 'The payment window only opens once the worker has accepted your request.'],
  ['Ratings you can trust', 'Every review is tied to a completed and paid job. No fake reviews from strangers.'],
];

export default function Home() {
  const root = useRef(null);
  const navigate = useNavigate();
  const [meta, setMeta] = useState(null);
  const [featured, setFeatured] = useState([]);
  const [form, setForm] = useState({ profession: '', city: '' });

  useEffect(() => {
    getMeta().then(setMeta).catch(() => {});
    api('/workers', { params: { sort: 'rating', limit: 6 } }).then((d) => setFeatured(d.items)).catch(() => {});
  }, []);

  // The one orchestrated moment: hero headline lines slide up, then the search card and 3D scene arrive
  useMotion(() => {
    gsap
      .timeline({ defaults: { ease: 'power4.out' } })
      .from('.hero-title .line > span', { yPercent: 115, duration: 1, stagger: 0.12 })
      .from('.hero-sub', { opacity: 0, y: 14, duration: 0.6 }, '-=0.55')
      .from('.hero-search', { opacity: 0, y: 22, duration: 0.7 }, '-=0.45')
      .from('.hero-canvas', { opacity: 0, scale: 0.9, duration: 1.3 }, 0.1);

    // "How it works" is a real sequence, so a line draws itself along the steps as you scroll
    gsap.to('.steps', {
      '--p': 1,
      ease: 'none',
      scrollTrigger: { trigger: '.steps', start: 'top 80%', end: 'bottom 65%', scrub: true },
    });
  }, root, []);

  // Count-up for the live numbers (real values from the database)
  useMotion(() => {
    if (!meta) return;
    gsap.utils.toArray('[data-count]').forEach((el) => {
      const end = Number(el.dataset.count) || 0;
      const state = { v: 0 };
      gsap.to(state, {
        v: end,
        duration: 1.6,
        ease: 'power2.out',
        scrollTrigger: { trigger: el, start: 'top 90%', once: true },
        onUpdate: () => (el.textContent = Math.round(state.v).toLocaleString('en-IN')),
      });
    });
  }, root, [meta]);

  useMotion(() => {
    if (!featured.length) return;
    gsap.from('.featured .worker-card', {
      y: 28, opacity: 0, duration: 0.6, stagger: 0.08, ease: 'power3.out',
      scrollTrigger: { trigger: '.featured', start: 'top 85%', once: true },
    });
  }, root, [featured.length]);

  const search = (e) => {
    e.preventDefault();
    const p = new URLSearchParams();
    if (form.profession) p.set('profession', form.profession);
    if (form.city.trim()) p.set('city', form.city.trim());
    navigate(`/workers?${p.toString()}`);
  };

  const stats = meta?.stats;

  return (
    <div ref={root}>
      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-copy">
            <h1 className="hero-title">
              <span className="line"><span>Leaking tap?</span></span>
              <span className="line"><span>Tripping switch?</span></span>
              <span className="line"><span>Hire a rated mistri.</span></span>
            </h1>
            <p className="hero-sub">
              Find plumbers, electricians, carpenters and more in your city. Book, pay online, chat live and leave a review.
            </p>
            <form className="hero-search" onSubmit={search}>
              <label className="field">
                <span>What do you need?</span>
                <select value={form.profession} onChange={(e) => setForm({ ...form, profession: e.target.value })}>
                  <option value="">Any kind of work</option>
                  {(meta?.professions || []).map((p) => <option key={p}>{p}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Your city</span>
                <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="e.g. Lucknow" autoComplete="address-level2" />
              </label>
              <button className="btn btn-primary">Find workers</button>
            </form>
          </div>
          <Suspense fallback={<div className="hero-canvas" />}>
            <Hero3D />
          </Suspense>
        </div>
        <div className="hazard" aria-hidden="true" />
      </section>

      <section className="section">
        <div className="container">
          <h2>Browse by trade</h2>
          <ul className="trades">
            {(meta?.professions || Object.keys(EMOJI)).map((p) => (
              <li key={p}>
                <Link to={`/workers?profession=${encodeURIComponent(p)}`}>
                  <span aria-hidden="true">{EMOJI[p]}</span> {p}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section featured">
        <div className="container">
          <div className="section-head">
            <h2>Top rated near you</h2>
            <Link to="/workers" className="text-link">See all workers</Link>
          </div>
          <div className="grid-workers">
            {featured.length
              ? featured.map((w) => <WorkerCard key={w._id} worker={w} />)
              : Array.from({ length: 3 }, (_, i) => <div key={i} className="skeleton card-skeleton" />)}
          </div>
          {!featured.length && meta && (
            <p className="muted">No workers have joined yet. Run <code>npm run seed</code> to add demo workers.</p>
          )}
        </div>
      </section>

      <section className="section" id="how">
        <div className="container">
          <h2>How hiring works</h2>
          <ol className="steps">
            <li className="steps-line" aria-hidden="true" />
            {STEPS.map((s, i) => (
              <li className="step" key={s.t}>
                <span className="step-n">{i + 1}</span>
                <h3>{s.t}</h3>
                <p>{s.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section band">
        <div className="container">
          <h2>Built so both sides feel safe</h2>
          <div className="trust">
            {TRUST.map(([t, d]) => (
              <div key={t}>
                <h3>{t}</h3>
                <p>{d}</p>
              </div>
            ))}
          </div>
          <dl className="stats">
            <div><dt>workers</dt><dd data-count={stats?.workers ?? 0}>0</dd></div>
            <div><dt>jobs completed</dt><dd data-count={stats?.jobs ?? 0}>0</dd></div>
            <div><dt>reviews</dt><dd data-count={stats?.reviews ?? 0}>0</dd></div>
            <div><dt>cities</dt><dd data-count={stats?.cities ?? 0}>0</dd></div>
          </dl>
        </div>
      </section>

      <section className="section cta">
        <div className="container cta-inner">
          <div>
            <h2>Are you a plumber, electrician or carpenter?</h2>
            <p>Create a free profile, set your own hourly rate and get job requests from people near you.</p>
          </div>
          <Link className="btn btn-primary" to="/register?role=worker">Join as a worker</Link>
        </div>
      </section>
    </div>
  );
}
