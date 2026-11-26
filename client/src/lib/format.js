export const inr = (n) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n || 0);

export const dateTime = (d) =>
  new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

export const timeOnly = (d) => new Date(d).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

export const initials = (name = '') =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

export const EMOJI = {
  Plumber: '🔧',
  Electrician: '💡',
  Carpenter: '🪚',
  Painter: '🎨',
  'AC Technician': '❄️',
  Mason: '🧱',
  'House Cleaner': '🧹',
  Mechanic: '🛠️',
  Gardener: '🌿',
  'Appliance Repair': '🔌',
};

// value for <input type="datetime-local" min=...> : local time, 1 hour from now
export const minSchedule = () => {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};
