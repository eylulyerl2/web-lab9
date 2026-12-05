import { useState } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../useAuth.js';
import ErrorMessage from '../components/ErrorMessage.jsx';

// One page for both logging in and creating an account.
function LoginPage() {
  const { user, login, register, notice, clearNotice } = useAuth();
  const location = useLocation();
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  // The page the user asked for before being sent here (set by ProtectedRoute).
  const from = location.state?.from;
  const target = from ? `${from.pathname}${from.search ?? ''}${from.hash ?? ''}` : '/books';

  // Signed in (also right after a successful login): go back to the page that was asked for.
  if (user) {
    return <Navigate to={target} replace />;
  }

  const isLogin = mode === 'login';

  function switchMode() {
    setMode(isLogin ? 'register' : 'login');
    setPassword('');
    setError(null);
    clearNotice();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    clearNotice();
    try {
      if (isLogin) {
        await login(email, password);
      } else {
        await register(email, password);
      }
      // Nothing else to do: the new user makes this page render <Navigate> above.
    } catch (err) {
      // Show the server's own message, for example "Invalid email or password." or the 400 details.
      setError(err);
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page">
      <form className="auth-form" onSubmit={handleSubmit}>
        <h1>Reading List</h1>
        <h2>{isLogin ? 'Log in' : 'Create an account'}</h2>

        {notice && (
          <p className="notice" role="status">
            {notice}
          </p>
        )}

        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            required
          />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={isLogin ? 'current-password' : 'new-password'}
            required
          />
        </label>
        {!isLogin && <p className="hint">At least 8 characters.</p>}

        <ErrorMessage error={error} />

        <button type="submit" disabled={submitting}>
          {submitting ? 'Please wait...' : isLogin ? 'Log in' : 'Create account'}
        </button>

        <p className="switch-mode">
          {isLogin ? 'No account yet?' : 'Already have an account?'}{' '}
          <button type="button" className="link-button" onClick={switchMode} disabled={submitting}>
            {isLogin ? 'Create one' : 'Log in'}
          </button>
        </p>
      </form>
    </div>
  );
}

export default LoginPage;