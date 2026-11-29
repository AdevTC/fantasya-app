import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import LoadingSpinner from './LoadingSpinner';

/** Solo superadmins; el resto vuelve a sus ligas. */
export default function SuperAdminRoute() {
    const { user, profile, loading } = useAuth();
    if (loading) return <LoadingSpinner fullScreen />;
    if (!user || !profile || profile.appRole !== 'superadmin') return <Navigate to="/dashboard" replace />;
    return <Outlet />;
}
