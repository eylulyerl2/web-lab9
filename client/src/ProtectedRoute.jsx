import { Navigate, useLocation } from 'react-router';
import { useAuth } from './useAuth.js';

// Renders the page only for a signed-in user. Everyone else is sent to /login,
// and the page they asked for is passed along so the login page can send them back.
function ProtectedRoute({ children }) {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return children;
}

export default ProtectedRoute;