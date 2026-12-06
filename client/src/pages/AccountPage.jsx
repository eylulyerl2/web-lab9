import { useEffect, useState } from 'react';
import { getMe } from '../api/auth.js';
import { useAuth } from '../useAuth.js';
import UserBar from '../components/UserBar.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';

// Shows the account as the server sees it right now (GET /api/me), not the copy saved in localStorage.
function AccountPage() {
  const { updateUser } = useAuth();
  const [me, setMe] = useState({ data: null, error: null });

  useEffect(() => {
    const controller = new AbortController();

    getMe(controller.signal)
      .then((user) => {
        setMe({ data: user, error: null });
        // Keep the saved copy in step with the server, for example after a role change.
        updateUser(user);
      })
      .catch((error) => {
        if (error.name === 'AbortError') return;
        // A 401 is handled by the AuthContext (logout and redirect); anything else is shown here.
        setMe({ data: null, error });
      });

    return () => controller.abort();
  }, [updateUser]);

  const user = me.data;

  return (
    <div className="app">
      <header className="page-header">
        <h1>My account</h1>
        <UserBar />
      </header>

      <section className="account">
        <ErrorMessage error={me.error} />
        {!user && !me.error && <p>Loading...</p>}
        {user && (
          <dl>
            <dt>Email</dt>
            <dd>{user.email}</dd>
            <dt>Role</dt>
            <dd>{user.role}</dd>
            <dt>Account id</dt>
            <dd>{user.id}</dd>
            <dt>Member since</dt>
            <dd>{new Date(user.createdAt).toLocaleDateString()}</dd>
          </dl>
        )}
      </section>
    </div>
  );
}

export default AccountPage;