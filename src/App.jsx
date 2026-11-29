import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { useAuth } from './hooks/useAuth';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import ThemedToaster from './components/ThemedToaster';
import LoadingSpinner from './components/LoadingSpinner';
import EnvironmentBanner from './components/EnvironmentBanner';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import SuperAdminRoute from './components/SuperAdminRoute';
import ScrollToTop from './components/ScrollToTop';
import { CommandPaletteProvider } from './context/CommandPaletteContext';

// Cada pantalla se descarga solo cuando se visita.
const LandingPage = lazy(() => import('./pages/LandingPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const LeaguePage = lazy(() => import('./pages/LeaguePage'));
const CompleteProfilePage = lazy(() => import('./pages/CompleteProfilePage'));
const UserProfilePage = lazy(() => import('./pages/UserProfilePage'));
const PlayersPage = lazy(() => import('./pages/PlayersPage'));
const SuperAdminPage = lazy(() => import('./pages/SuperAdminPage'));
const FeedPage = lazy(() => import('./pages/FeedPage'));
const SearchPage = lazy(() => import('./pages/SearchPage'));
const EditProfilePage = lazy(() => import('./pages/EditProfilePage'));
const SavedPostsPage = lazy(() => import('./pages/SavedPostsPage'));
const AchievementsPage = lazy(() => import('./pages/AchievementsPage'));
const ChatPage = lazy(() => import('./pages/ChatPage'));
const ChatListPage = lazy(() => import('./pages/ChatListPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

function InitialRoute() {
  const { user, profile, loading } = useAuth();

  if (loading) {
    return <LoadingSpinner fullScreen text="Cargando..." />;
  }

  if (!user) return <LandingPage />;
  return profile
    ? <Navigate to="/dashboard" replace />
    : <Navigate to="/complete-profile" replace />;
}

const PageFallback = () => <LoadingSpinner text="Cargando..." />;

const AppWithLayout = () => (
  <Layout>
    <Suspense fallback={<PageFallback />}>
      <Outlet />
    </Suspense>
  </Layout>
);

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ThemedToaster />
        <EnvironmentBanner />
        <Router>
          <ScrollToTop />
          <CommandPaletteProvider>
          <Suspense fallback={<LoadingSpinner fullScreen text="Cargando..." />}>
            <Routes>
              <Route path="/" element={<InitialRoute />} />
              <Route path="/login" element={<LoginPage />} />

              <Route element={<ProtectedRoute />}>
                {/* Pantallas con la navegación principal */}
                <Route element={<AppWithLayout />}>
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/league/:leagueId" element={<LeaguePage />} />
                  <Route path="/profile/:username" element={<UserProfilePage />} />
                  <Route path="/feed" element={<FeedPage />} />
                  <Route path="/jugadores" element={<PlayersPage />} />
                  <Route path="/chats" element={<ChatListPage />} />
                  <Route path="/search" element={<SearchPage />} />
                  <Route path="/edit-profile" element={<EditProfilePage />} />
                  <Route path="/saved-posts" element={<SavedPostsPage />} />
                  <Route path="/achievements" element={<AchievementsPage />} />
                </Route>

                {/* Pantallas a pantalla completa */}
                <Route path="/chat/:chatId" element={<ChatPage />} />
                <Route path="/complete-profile" element={<CompleteProfilePage />} />

                {/* Solo superadministradores */}
                <Route element={<SuperAdminRoute />}>
                  <Route element={<AppWithLayout />}>
                    <Route path="/players-database" element={<Navigate to="/jugadores?vista=gestion" replace />} />
                    <Route path="/super-admin" element={<SuperAdminPage />} />
                  </Route>
                </Route>
              </Route>

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
          </CommandPaletteProvider>
        </Router>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
