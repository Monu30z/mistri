import { initials } from '../lib/format.js';

export default function Avatar({ name, size = 56 }) {
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.36 }} aria-hidden="true">
      {initials(name)}
    </span>
  );
}
