// Read-only stars with fractional fill (CSS variable --v drives the width of the filled layer)
export function Stars({ value = 0, size = 16 }) {
  return (
    <span className="stars" role="img" aria-label={`Rated ${value} out of 5`} style={{ '--v': value, fontSize: size }}>
      ★★★★★
    </span>
  );
}

// Keyboard friendly star picker (radio group)
export function StarInput({ value, onChange }) {
  return (
    <div className="star-input" role="radiogroup" aria-label="Your rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} star${n > 1 ? 's' : ''}`}
          className={n <= value ? 'on' : ''}
          onClick={() => onChange(n)}
        >
          ★
        </button>
      ))}
    </div>
  );
}
