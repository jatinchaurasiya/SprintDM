import { Link } from 'react-router-dom';
import { SIGNUP_URL } from '../lib/urls';

export function NotFoundPage() {
  return (
    <section className="py-20">
      <div className="site-container max-w-xl text-center flex flex-col items-center gap-4">
        <h1 className="text-3xl font-semibold">Page not found</h1>
        <p className="text-secondary">
          The page you requested on sprintdm.site does not exist or moved.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link to="/" className="site-btn-primary">
            Back to SprintDM home
          </Link>
          <Link to="/features" className="site-btn-secondary">
            Explore features
          </Link>
          <a href={SIGNUP_URL} className="site-btn-secondary">
            Open app
          </a>
        </div>
      </div>
    </section>
  );
}
