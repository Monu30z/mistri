import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="container narrow empty">
      <h1>This page does not exist</h1>
      <p>The link may be old or mistyped.</p>
      <Link className="btn btn-primary" to="/workers">Find a worker</Link>
    </div>
  );
}
