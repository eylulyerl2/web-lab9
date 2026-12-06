import { NavLink } from 'react-router';
import { useAuth } from '../useAuth.js';

// Shows who is signed in (email and role), links to the two pages and lets the user log out.
function UserBar() {
  const { user, logout } = useAuth();
  if (!user) return null;

  return (
    <div className="user-bar">
      <nav className="nav-links">
        <NavLink to="/books">Books</NavLink>
        <NavLink to="/account">My account</NavLink>
      </nav>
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