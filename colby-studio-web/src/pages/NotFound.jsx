import { Link } from 'react-router-dom';
import vinyl from '../assets/a_side_vinyl.webp';
import '../styles/NotFound.css';

/** Shown for any address that isn't a page (the catch-all route in App.jsx) */
export default function NotFound() {
  return (
    <main className="not-found">
      <div className="not-found__text">
        <p className="not-found__kicker">Error 404</p>
        <h1 className="not-found__title">Wrong <span>track</span></h1>
        <p className="not-found__lead">
          This page isn&rsquo;t on the record. It may have moved, or the link has a typo.
        </p>
        <div className="not-found__actions">
          <Link to="/" className="not-found__btn">Back to home</Link>
          <Link to="/booking" className="not-found__btn not-found__btn--ghost">Book a session</Link>
        </div>
      </div>

      <div className="not-found__record" aria-hidden="true">
        <img src={vinyl} alt="" className="not-found__vinyl" />
        <span className="not-found__label">404</span>
      </div>
    </main>
  );
}
