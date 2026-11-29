import React, { useState, useEffect } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, sendEmailVerification, GoogleAuthProvider, signInWithPopup, sendPasswordResetEmail, onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../config/firebase';
import { Mail, Lock, Eye, EyeOff, UserPlus, ArrowLeft } from '../components/icons';
import Logo from '../components/Logo';
import { useAuth } from '../hooks/useAuth';
import toast from 'react-hot-toast';
import { createProfile } from '../services/admin-api';
import {
    getUsernameValidationError,
    normalizeUsername,
} from '../config/username';
import { finishRegistration } from '../config/registration-flow';
import { requiresEmailVerification } from '../config/email-verification';
import { usePageTitle } from '../hooks/usePageTitle';

// Mensajes de Firebase Auth en castellano y sin tecnicismos.
function authErrorMessage(error, fallback) {
    switch (error?.code) {
        case 'auth/invalid-credential':
        case 'auth/wrong-password':
        case 'auth/user-not-found':
        case 'auth/invalid-email':
            return 'Correo o contraseña incorrectos.';
        case 'auth/too-many-requests':
            return 'Demasiados intentos. Espera unos minutos o recupera la contraseña.';
        case 'auth/network-request-failed':
            return 'Sin conexión. Revisa tu internet e inténtalo otra vez.';
        case 'auth/email-already-in-use':
            return 'Ya hay una cuenta con ese correo. Prueba a entrar.';
        case 'auth/weak-password':
            return 'La contraseña debe tener al menos 6 caracteres.';
        case 'auth/user-disabled':
            return 'Esta cuenta está desactivada.';
        default:
            return fallback;
    }
}

export default function LoginPage() {
    usePageTitle('Entrar');
    const [isLogin, setIsLogin] = useState(true);
    const [isResetPassword, setIsResetPassword] = useState(false);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [username, setUsername] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [verificationPending, setVerificationPending] = useState(null);
    const navigate = useNavigate();
    const location = useLocation();
    const { user: sessionUser, profile: sessionProfile } = useAuth();
    // Vuelve a la página que se intentaba abrir antes de pedir el acceso.
    const from = location.state?.from;
    const redirectTo = from?.pathname && from.pathname !== '/login' ? `${from.pathname}${from.search || ''}` : '/dashboard';

    useEffect(() => {
        setError('');
    }, [isLogin, isResetPassword]);

    useEffect(() => onAuthStateChanged(auth, (currentUser) => {
        setVerificationPending(
            requiresEmailVerification(currentUser) ? currentUser : null,
        );
    }), []);

    const handleGoogleSignIn = async () => {
        setLoading(true);
        setError('');
        const provider = new GoogleAuthProvider();
        try {
            const result = await signInWithPopup(auth, provider);
            const user = result.user;
            
            const userDocRef = doc(db, 'users', user.uid);
            const userDoc = await getDoc(userDocRef);

            if (!userDoc.exists() || !userDoc.data().username) {
                navigate('/complete-profile');
            } else {
                navigate(redirectTo, { replace: true });
            }
        } catch (error) {
            if (error?.code === 'auth/popup-closed-by-user' || error?.code === 'auth/cancelled-popup-request') return;
            toast.error(authErrorMessage(error, 'No se pudo entrar con Google.'));
        } finally {
            setLoading(false);
        }
    };

    const handleResetPassword = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        if (!email) {
            setError('Escribe tu correo.');
            setLoading(false);
            return;
        }

        try {
            await sendPasswordResetEmail(auth, email);
            toast.success('Te hemos enviado el enlace. Revisa también la carpeta de spam.');
            setIsResetPassword(false);
        } catch (error) {
            console.error(error);
            toast.error(error.code === 'auth/user-not-found'
                ? 'No hay ninguna cuenta con ese correo.'
                : authErrorMessage(error, 'No se pudo enviar el correo. Inténtalo de nuevo.'));
        } finally {
            setLoading(false);
        }
    };

    const handleResendVerification = async () => {
        const currentUser = verificationPending || auth.currentUser;
        if (!currentUser) {
            toast.error('Inicia sesión de nuevo para reenviar el correo.');
            return;
        }

        setLoading(true);
        try {
            await sendEmailVerification(currentUser);
            toast.success('Correo de verificación reenviado. Revisa también spam.');
            await auth.signOut();
            setVerificationPending(null);
            setIsLogin(true);
        } catch (verificationError) {
            console.error('Error al reenviar la verificación:', verificationError);
            toast.error('No se pudo reenviar todavía. Puedes volver a intentarlo.');
        } finally {
            setLoading(false);
        }
    };
    
    const handleAuthSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        if (isLogin) {
            try {
                const userCredential = await signInWithEmailAndPassword(auth, email, password);
                const user = userCredential.user;

                const profile = await getDoc(doc(db, 'users', user.uid));
                if (!profile.exists() || !profile.data().username) {
                    navigate('/complete-profile');
                    return;
                }

                if (requiresEmailVerification(user)) {
                    setVerificationPending(user);
                    toast.error('Verifica tu correo o solicita uno nuevo para continuar.');
                    return;
                }
                
                navigate(redirectTo, { replace: true });
            } catch (loginError) {
                const message = authErrorMessage(loginError, 'No se pudo entrar. Inténtalo de nuevo.');
                setError(message);
            } finally {
                setLoading(false);
            }
        } else {
            if (password !== confirmPassword) {
                setError('Las contraseñas no coinciden.');
                setLoading(false);
                return;
            }

            const validationError = getUsernameValidationError(username);
            if (validationError) {
                setError(validationError);
                setLoading(false);
                return;
            }

            try {
                const userCredential = await createUserWithEmailAndPassword(auth, email, password);
                const user = userCredential.user;
                const normalizedUsername = normalizeUsername(username);
                const result = await finishRegistration({
                    createProfile,
                    sendVerification: sendEmailVerification,
                    user,
                    username: normalizedUsername,
                });

                if (result.status === 'profile-incomplete') {
                    toast.error(
                        result.error?.code === 'functions/already-exists'
                            ? 'Ese nombre ya está ocupado. Elige otro para completar tu perfil.'
                            : 'La cuenta está creada; completa ahora tu perfil.',
                    );
                    navigate('/complete-profile');
                    return;
                }

                if (result.status === 'verification-pending') {
                    setVerificationPending(user);
                    toast.error(
                        'La cuenta y el perfil están creados, pero el correo no pudo ' +
                        'enviarse. Puedes reintentarlo sin perder datos.',
                    );
                    return;
                }
                
                toast.success('Cuenta creada. Te hemos enviado un correo para verificarla (mira también en spam).', { duration: 10000 });

                await auth.signOut();
                setIsLogin(true);
                
            } catch (err) {
                setError(err.code === 'auth/user-token-expired'
                    ? 'La sesión caducó. Vuelve a intentarlo.'
                    : authErrorMessage(err, 'No se pudo crear la cuenta. Inténtalo de nuevo.'));
                console.error("Error de registro:", err);
            } finally {
                setLoading(false);
            }
        }
    };
    
    // Con sesión y perfil completos no tiene sentido ver el formulario.
    if (sessionUser && sessionProfile && !requiresEmailVerification(sessionUser) && !loading) {
        return <Navigate to={redirectTo} replace />;
    }

    const mode = isResetPassword ? 'reset' : isLogin ? 'login' : 'register';
    const titles = {
        login: ['Entra en tu liga', 'Clasificación, jornadas, mercado y porra en un sitio.'],
        register: ['Crea tu cuenta', 'Gratis. Solo necesitas un correo.'],
        reset: ['Recupera el acceso', 'Te enviamos un enlace para elegir otra contraseña.'],
    };

    return (
        <div className="min-h-[100dvh] bg-canvas lg:grid lg:grid-cols-[1fr_minmax(28rem,36rem)]">
            <aside className="hidden lg:flex relative overflow-hidden bg-[#0B1020] text-white p-12 flex-col justify-between">
                <div aria-hidden="true" className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'repeating-linear-gradient(90deg, #fff 0 1px, transparent 1px 96px)' }} />
                <div aria-hidden="true" className="absolute -right-40 top-1/2 -translate-y-1/2 w-[34rem] h-[34rem] rounded-full border-2 border-white/10" />
                <div aria-hidden="true" className="absolute right-[13.5rem] inset-y-0 w-0.5 bg-white/10" />
                <Logo to="/" className="!text-white relative" />
                <div className="relative max-w-md">
                    <p className="eyebrow !text-brand-300">Fantasy de LaLiga entre amigos</p>
                    <h1 className="font-display font-bold uppercase text-6xl leading-[0.95] mt-3">Tu liga, con todos los números.</h1>
                    <p className="text-white/70 mt-4 text-lg">Lleva la clasificación, las jornadas, los fichajes y la porra de tu liga, y mira estadísticas que la app oficial no enseña.</p>
                </div>
                <p className="relative text-sm text-white/50">Fantasya no está afiliada a LaLiga.</p>
            </aside>

            <main className="flex flex-col justify-center px-4 py-10 sm:px-10">
                <div className="w-full max-w-sm mx-auto">
                    <Logo to="/" className="lg:hidden mb-8" />
                    <h2 className="heading text-3xl">{titles[mode][0]}</h2>
                    <p className="text-muted mt-1">{titles[mode][1]}</p>

                    {mode !== 'reset' && (
                        <div className="seg w-full mt-6" role="tablist" aria-label="Acceso">
                            <button type="button" role="tab" aria-selected={isLogin} onClick={() => setIsLogin(true)} className={`seg-item flex-1 ${isLogin ? 'seg-item-active' : ''}`}>Entrar</button>
                            <button type="button" role="tab" aria-selected={!isLogin} onClick={() => setIsLogin(false)} className={`seg-item flex-1 ${!isLogin ? 'seg-item-active' : ''}`}>Crear cuenta</button>
                        </div>
                    )}

                    {mode === 'reset' ? (
                        <form onSubmit={handleResetPassword} className="space-y-4 mt-6">
                            <div>
                                <label className="label" htmlFor="login-email">Correo</label>
                                <div className="relative">
                                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-subtle" size={18} />
                                    <input id="login-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="input !pl-10" placeholder="tu@correo.com" />
                                </div>
                            </div>
                            {error && <p className="text-sm text-down" role="alert">{error}</p>}
                            <button type="submit" disabled={loading} className="btn-primary w-full">{loading ? 'Enviando...' : 'Enviar enlace'}</button>
                            <button type="button" onClick={() => setIsResetPassword(false)} className="btn-ghost w-full">
                                <ArrowLeft size={16} /> Volver
                            </button>
                        </form>
                    ) : (
                        <form onSubmit={handleAuthSubmit} className="space-y-4 mt-6">
                            {!isLogin && (
                                <div>
                                    <label className="label" htmlFor="login-username">Nombre de usuario</label>
                                    <div className="relative">
                                        <UserPlus className="absolute left-3 top-1/2 -translate-y-1/2 text-subtle" size={18} />
                                        <input id="login-username" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} required className="input !pl-10" placeholder="pepe_123" />
                                    </div>
                                    <p className="text-xs text-muted mt-1">De 3 a 16 caracteres: minúsculas, números, «_» y «.».</p>
                                </div>
                            )}
                            <div>
                                <label className="label" htmlFor="login-email">Correo</label>
                                <div className="relative">
                                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-subtle" size={18} />
                                    <input id="login-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="input !pl-10" placeholder="tu@correo.com" />
                                </div>
                            </div>
                            <div>
                                <div className="flex items-baseline justify-between">
                                    <label className="label" htmlFor="login-password">Contraseña</label>
                                    {isLogin && (
                                        <button type="button" onClick={() => setIsResetPassword(true)} className="text-xs font-semibold text-brand-text hover:underline">
                                            ¿La has olvidado?
                                        </button>
                                    )}
                                </div>
                                <div className="relative">
                                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-subtle" size={18} />
                                    <input id="login-password" type={showPassword ? 'text' : 'password'} autoComplete={isLogin ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={isLogin ? undefined : 6} className="input !pl-10 !pr-11" />
                                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-1.5 top-1/2 -translate-y-1/2 icon-btn !w-8 !h-8" aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
                                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                    </button>
                                </div>
                            </div>
                            {!isLogin && (
                                <div>
                                    <label className="label" htmlFor="login-password-2">Repite la contraseña</label>
                                    <div className="relative">
                                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-subtle" size={18} />
                                        <input id="login-password-2" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required className="input !pl-10" />
                                    </div>
                                </div>
                            )}

                            {error && <p className="text-sm text-down" role="alert">{error}</p>}

                            {verificationPending && (
                                <div className="rounded-xl border border-gold/40 bg-gold/10 p-3 text-sm text-fg">
                                    <p className="mb-2">Tu cuenta está creada. Verifica el correo para entrar.</p>
                                    <button type="button" onClick={handleResendVerification} disabled={loading} className="btn-secondary w-full text-sm">
                                        Reenviar correo de verificación
                                    </button>
                                </div>
                            )}

                            <button type="submit" disabled={loading} className="btn-primary w-full">
                                {loading ? 'Un momento...' : (isLogin ? 'Entrar' : 'Crear cuenta')}
                            </button>
                        </form>
                    )}

                    {mode !== 'reset' && (
                        <>
                            <div className="flex items-center gap-3 my-5 text-xs text-muted">
                                <span className="flex-1 border-t" /> o <span className="flex-1 border-t" />
                            </div>
                            <button type="button" onClick={handleGoogleSignIn} disabled={loading} className="btn-secondary w-full">
                                <svg className="w-5 h-5" viewBox="0 0 48 48" aria-hidden="true">
                                    <path fill="#4285F4" d="M24 9.5c3.2 0 6.1 1.1 8.4 3.2l6.3-6.3C34.9 2.8 29.8 1 24 1 14.9 1 7.4 6.6 4.1 14.5l7.9 6.2C13.6 13.5 18.4 9.5 24 9.5z"></path>
                                    <path fill="#34A853" d="M46.2 25.4c0-1.7-.2-3.4-.5-5H24v9.3h12.5c-.5 3-2.1 5.6-4.5 7.3l7.4 5.7c4.3-4 6.8-9.8 6.8-16.3z"></path>
                                    <path fill="#FBBC05" d="M12 20.7C11.5 19.2 11.2 17.6 11.2 16S11.5 12.8 12 11.3l-7.9-6.2C1.5 10.5 0 15.1 0 20s1.5 9.5 4.1 14.9l7.9-6.2z"></path>
                                    <path fill="#EA4335" d="M24 47c5.8 0 10.9-1.9 14.5-5.2l-7.4-5.7c-1.9 1.3-4.3 2.1-7.1 2.1-5.6 0-10.4-4-12.2-9.5l-7.9 6.2C7.4 41.4 14.9 47 24 47z"></path>
                                </svg>
                                Continuar con Google
                            </button>
                        </>
                    )}
                </div>
            </main>
        </div>
    );
}
