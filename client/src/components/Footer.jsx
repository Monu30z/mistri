import { Link } from 'react-router-dom';
import { Logo } from './Navbar.jsx';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div>
          <Logo />
          <p>Hire trusted plumbers, electricians, carpenters and more in your city.</p>
        </div>
        <nav aria-label="Footer">
          <Link to="/workers">Find workers</Link>
          <Link to="/register?role=worker">Join as a worker</Link>
          <Link to="/login">Sign in</Link>
        </nav>
      </div>
    </footer>
  );
}
