import React, { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { auth } from '../config/firebase';
import { sendEmailVerification } from 'firebase/auth';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { createProfile } from '../services/admin-api';
import {
    getUsernameValidationError,
    normalizeUsername,
} from '../config/username';
import { requiresEmailVerification } from '../config/email-verification';
import Logo from '../components/Logo';
import { usePageTitle } from '../hooks/usePageTitle';

export default function CompleteProfilePage() {
    usePageTitle('Completa tu perfil');
    const { user } = useAuth();
    const navigate = useNavigate();
    const [username, setUsername] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleProfileComplete = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        const validationError = getUsernameValidationError(username);
        if (validationError) {
            setError(validationError);
            toast.error(validationError);
            setLoading(false);
            return;
        }

        try {
            await createProfile(normalizeUsername(username));

            toast.success('Perfil creado. Bienvenido a Fantasya');
            if (requiresEmailVerification(user)) {
                try {
                    await sendEmailVerification(user);
                    toast.success('Te hemos enviado el correo de verificación.');
                    await auth.signOut();
                } catch (verificationError) {
                    console.error(verificationError);
                    toast.error(
                        'El perfil está guardado. Reintenta el correo desde la pantalla de acceso.',
                    );
                }
                navigate('/login');
                return;
            }
            navigate('/dashboard');

        } catch (err) {
            console.error(err);
            const message = err.code === 'functions/already-exists'
                ? 'Este nombre de usuario ya está en uso.'
                : (err.message || 'No se pudo completar el perfil.');
            setError(message);
            toast.error(message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-[100dvh] bg-canvas grid place-items-center px-4 py-10">
            <div className="w-full max-w-sm">
                <Logo className="mb-8" to="/" />
                <div className="card p-6">
                    <p className="eyebrow">Último paso</p>
                    <h1 className="heading text-3xl mt-1">Elige tu nombre</h1>
                    <p className="text-sm text-muted mt-1">Es como te verán el resto de mánagers. No se puede cambiar después.</p>
                    <form onSubmit={handleProfileComplete} className="mt-5 space-y-4" noValidate>
                        <div>
                            <label className="label" htmlFor="complete-username">Nombre de usuario</label>
                            <div className="relative">
                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-subtle">@</span>
                                <input
                                    id="complete-username"
                                    type="text"
                                    value={username}
                                    onChange={(e) => setUsername(e.target.value.toLowerCase())}
                                    className="input !pl-8"
                                    placeholder="pepe_123"
                                    autoComplete="username"
                                    autoCapitalize="none"
                                    spellCheck={false}
                                    aria-invalid={Boolean(error)}
                                    aria-describedby="complete-username-help"
                                    autoFocus
                                />
                            </div>
                            <p id="complete-username-help" className="text-xs text-muted mt-1.5">De 3 a 16 caracteres: minúsculas, números, «_» y «.».</p>
                        </div>
                        {error && <p className="text-sm text-down" role="alert">{error}</p>}
                        <button type="submit" disabled={loading} className="btn-primary w-full">
                            {loading ? 'Guardando...' : 'Empezar'}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
}
