import { useAuthContext } from '../context/AuthContext';

/** Sesión y perfil del usuario actual: { user, profile, loading }. */
export function useAuth() {
  return useAuthContext();
}
