import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { requiresEmailVerification } from '../config/email-verification';
import LoadingSpinner from './LoadingSpinner';

export default function ProtectedRoute() {
    const { user, loading } = useAuth();
    const location = useLocation();

    if (loading) return <LoadingSpinner fullScreen />;

    // Sin sesión: a la pantalla de acceso, recordando adónde ibas (p. ej. un enlace a una liga).
    if (!user) return <Navigate to="/login" replace state={{ from: location }} />;

    if (location.pathname === '/complete-profile') return <Outlet />;

    if (requiresEmailVerification(user)) return <Navigate to="/login" replace />;

    return <Outlet />;
}
