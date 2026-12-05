import { useAuth } from '../useAuth.js';

// Shows who is signed in (email and role) and lets them log out.
function UserBar() {
  const { user, logout } = useAuth();
  if (!user) return null;

  return (
    <div className="user-bar">
      <span>
        Signed in as <strong>{user.email}</strong> <span className="role">{user.role}</span>
      </span>
      <button type="button" onClick={() => logout()}>
        Log out
      </button>
    </div>
  );
}

export default UserBar;