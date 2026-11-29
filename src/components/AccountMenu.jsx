import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { auth } from '../config/firebase';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../context/ThemeContext';
import Avatar from './Avatar';
import { User, Medal, Bookmark, Edit, Shield, UserCog, Moon, Sun, LogOut } from './icons';

const MenuLink = ({ to, icon, children, onSelect }) => (
    <Link
        to={to}
        onClick={onSelect}
        role="menuitem"
        className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold text-fg hover:bg-surface-2"
    >
        {React.createElement(icon, { size: 18, className: 'text-muted' })}
        {children}
    </Link>
);

/** Menú de la cuenta: perfil, logros, guardados, tema, administración y salir. */
export default function AccountMenu() {
    const { profile } = useAuth();
    const { theme, toggleTheme } = useTheme();
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const ref = useRef(null);

    useEffect(() => {
        if (!open) return undefined;
        const onPointer = (event) => {
            if (ref.current && !ref.current.contains(event.target)) setOpen(false);
        };
        const onKey = (event) => {
            if (event.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', onPointer);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onPointer);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    if (!profile) return null;
    const close = () => setOpen(false);

    const handleLogout = async () => {
        close();
        await signOut(auth);
        navigate('/');
    };

    return (
        <div className="relative" ref={ref}>
            <button
                type="button"
                onClick={() => setOpen((value) => !value)}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label="Menú de tu cuenta"
                className="rounded-full focus-visible:outline-offset-4"
            >
                <Avatar src={profile.photoURL} name={profile.username} size="sm" />
            </button>

            {open && (
                <div
                    role="menu"
                    className="absolute right-0 top-full mt-2 w-64 card p-2 shadow-xl z-50"
                >
                    <div className="px-3 py-2.5 mb-1 border-b">
                        <p className="font-bold text-fg truncate">{profile.username}</p>
                        <p className="text-xs text-muted">Nivel {Math.floor((profile.xp || 0) / 1000)} · {(profile.xp || 0).toLocaleString('es-ES')} XP</p>
                    </div>
                    <MenuLink to={`/profile/${profile.username}`} icon={User} onSelect={close}>Mi perfil</MenuLink>
                    <MenuLink to="/achievements" icon={Medal} onSelect={close}>Logros</MenuLink>
                    <MenuLink to="/saved-posts" icon={Bookmark} onSelect={close}>Guardados</MenuLink>
                    <MenuLink to="/edit-profile" icon={Edit} onSelect={close}>Editar perfil</MenuLink>
                    {profile.appRole === 'superadmin' && (
                        <>
                            <p className="eyebrow px-3 pt-3 pb-1">Administración</p>
                            <MenuLink to="/jugadores?vista=gestion" icon={Shield} onSelect={close}>Gestionar jugadores</MenuLink>
                            <MenuLink to="/super-admin" icon={UserCog} onSelect={close}>Usuarios</MenuLink>
                        </>
                    )}
                    <div className="border-t mt-1 pt-1">
                        <button
                            type="button"
                            role="menuitem"
                            onClick={toggleTheme}
                            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold text-fg hover:bg-surface-2"
                        >
                            {theme === 'dark' ? <Sun size={18} className="text-muted" /> : <Moon size={18} className="text-muted" />}
                            {theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
                        </button>
                        <button
                            type="button"
                            role="menuitem"
                            onClick={handleLogout}
                            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold text-down hover:bg-down/10"
                        >
                            <LogOut size={18} />
                            Cerrar sesión
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
