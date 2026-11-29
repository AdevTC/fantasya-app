import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../config/firebase';

const AuthContext = createContext(null);

/**
 * Una única suscripción a la sesión y al perfil del usuario para toda la app.
 * Antes cada componente que llamaba a useAuth() abría sus propios listeners.
 */
export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let unsubscribeProfile = () => {};

        const unsubscribeAuth = onAuthStateChanged(auth, (nextUser) => {
            unsubscribeProfile();
            unsubscribeProfile = () => {};

            if (!nextUser) {
                setUser(null);
                setProfile(null);
                setLoading(false);
                return;
            }

            setUser(nextUser);
            setLoading(true);
            unsubscribeProfile = onSnapshot(
                doc(db, 'users', nextUser.uid),
                (snapshot) => {
                    setProfile(snapshot.exists() ? snapshot.data() : null);
                    setLoading(false);
                },
                (error) => {
                    console.error('Error al obtener el perfil en tiempo real:', error);
                    setLoading(false);
                },
            );
        });

        return () => {
            unsubscribeAuth();
            unsubscribeProfile();
        };
    }, []);

    const value = useMemo(() => ({ user, profile, loading }), [user, profile, loading]);
    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components -- hook del propio contexto
export function useAuthContext() {
    const value = useContext(AuthContext);
    if (!value) throw new Error('useAuth debe usarse dentro de <AuthProvider>.');
    return value;
}
