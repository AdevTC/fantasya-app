import React, { useState } from 'react';
import { collection, query, where, getDocs, limit } from 'firebase/firestore';
import { db } from '../config/firebase';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { UserCog, Search, ShieldCheck, ShieldOff, RefreshCw, Database, ChevronRight } from '../components/icons';
import Avatar from '../components/Avatar';
import LoadingSpinner from '../components/LoadingSpinner';
import { recalculateXp, setUserAppRole } from '../services/admin-api';
import { usePageTitle } from '../hooks/usePageTitle';

export default function SuperAdminPage() {
    usePageTitle('Usuarios');
    const [searchTerm, setSearchTerm] = useState('');
    const [searchResults, setSearchResults] = useState([]);
    const [loading, setLoading] = useState(false);
    const [searched, setSearched] = useState(false);
    const [recalculating, setRecalculating] = useState(false);

    const handleSearch = async (e) => {
        e.preventDefault();
        const cleanedSearchTerm = searchTerm.trim().toLowerCase();
        if (cleanedSearchTerm.length < 3) {
            toast.error('Escribe al menos 3 caracteres.');
            return;
        }
        setLoading(true);
        setSearched(true);
        setSearchResults([]);

        try {
            const usersRef = collection(db, 'users');
            const usernameQuery = query(usersRef, 
                where("username", ">=", cleanedSearchTerm),
                where("username", "<=", cleanedSearchTerm + '\uf8ff'),
                limit(10)
            );
            
            const emailQuery = query(usersRef, 
                where("email", ">=", cleanedSearchTerm), 
                where("email", "<=", cleanedSearchTerm + '\uf8ff'),
                limit(10)
            );

            const [usernameSnapshot, emailSnapshot] = await Promise.all([
                getDocs(usernameQuery),
                getDocs(emailQuery)
            ]);

            const usersMap = new Map();
            usernameSnapshot.docs.forEach(doc => usersMap.set(doc.id, { id: doc.id, ...doc.data() }));
            emailSnapshot.docs.forEach(doc => usersMap.set(doc.id, { id: doc.id, ...doc.data() }));

            const users = Array.from(usersMap.values());
            setSearchResults(users);


        } catch (error) {
            console.error("Error al buscar usuarios:", error);
            toast.error('No se pudo realizar la búsqueda.');
        } finally {
            setLoading(false);
        }
    };

    const handleRoleChange = async (userId, username, newRole) => {
        if (!window.confirm(newRole === 'superadmin' ? `¿Dar permisos de superadmin a ${username}?` : `¿Quitar los permisos de superadmin a ${username}?`)) {
            return;
        }
        const loadingToast = toast.loading('Actualizando rol...');
        try {
            await setUserAppRole(userId, newRole);
            setSearchResults(prev => prev.map(user => 
                user.id === userId ? { ...user, appRole: newRole } : user
            ));
            toast.success('Rol actualizado', { id: loadingToast });
        } catch (error) {
            console.error("Error al cambiar el rol:", error);
            toast.error('No se pudo actualizar el rol.', { id: loadingToast });
        }
    };

    const handleRecalculateXP = async () => {
        if (!window.confirm('Se recalculará la XP de todos los usuarios. Puede tardar un poco. ¿Continuar?')) return;
        setRecalculating(true);
        const loadingToast = toast.loading('Recalculando XP...');
        try {
            await recalculateXp();
            toast.success('XP recalculada', { id: loadingToast });
        } catch (error) {
            console.error("Error recalculando XP:", error);
            toast.error('No se pudo recalcular la XP.', { id: loadingToast });
        } finally {
            setRecalculating(false);
        }
    };

    return (
        <div className="max-w-4xl mx-auto px-4 md:px-6 py-6 md:py-8 space-y-5">
            <div>
                <p className="eyebrow">Superadmin</p>
                <h1 className="heading text-3xl md:text-4xl">Administración</h1>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Link to="/jugadores?vista=gestion" className="card p-4 flex items-center gap-3 hover:bg-surface-2 transition-colors">
                    <span className="grid place-items-center w-11 h-11 rounded-xl bg-brand-soft text-brand-text"><Database size={22} /></span>
                    <span className="flex-1">
                        <span className="block font-bold text-fg">Base de jugadores</span>
                        <span className="block text-sm text-muted">Añadir, editar y sincronizar</span>
                    </span>
                    <ChevronRight size={18} className="text-subtle" />
                </Link>
                <section className="card p-4">
                    <div className="flex items-start gap-3">
                        <span className="grid place-items-center w-11 h-11 rounded-xl bg-gold/15 text-gold"><RefreshCw size={22} /></span>
                        <div className="flex-1">
                            <h2 className="font-bold text-fg">Recalcular XP</h2>
                            <p className="text-sm text-muted">Vuelve a sumar la experiencia de todos a partir de su historial.</p>
                        </div>
                    </div>
                    <button type="button" onClick={handleRecalculateXP} disabled={recalculating} className="btn-secondary w-full mt-3">
                        <RefreshCw size={16} className={recalculating ? 'animate-spin' : ''} />
                        {recalculating ? 'Calculando...' : 'Recalcular'}
                    </button>
                </section>
            </div>

            <section className="card p-4 sm:p-5 space-y-4">
                <h2 className="heading text-xl flex items-center gap-2"><UserCog size={20} /> Roles de usuario</h2>
                <form onSubmit={handleSearch} className="flex gap-2">
                    <div className="relative flex-1">
                        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-subtle" />
                        <input
                            type="search"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="input !pl-10"
                            placeholder="Nombre de usuario o correo"
                            aria-label="Buscar usuario por nombre o correo"
                        />
                    </div>
                    <button type="submit" disabled={loading} className="btn-primary">{loading ? 'Buscando...' : 'Buscar'}</button>
                </form>

                {loading ? (
                    <LoadingSpinner text="Buscando..." />
                ) : searched && searchResults.length === 0 ? (
                    <p className="text-muted text-sm">Ningún usuario coincide.</p>
                ) : searchResults.length > 0 && (
                    <ul className="divide-y border rounded-xl overflow-hidden">
                        {searchResults.map((user) => {
                            const isSuper = user.appRole === 'superadmin';
                            return (
                                <li key={user.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                                    <Avatar src={user.photoURL} name={user.username} size="md" />
                                    <div className="flex-1 min-w-[10rem]">
                                        <p className="font-bold text-fg">{user.username || 'Sin nombre'}</p>
                                        <p className="text-xs text-muted truncate">{user.email}</p>
                                    </div>
                                    <span className={`pill ${isSuper ? 'pill-brand' : 'pill-muted'}`}>{isSuper ? 'Superadmin' : 'Usuario'}</span>
                                    {isSuper ? (
                                        <button type="button" onClick={() => handleRoleChange(user.id, user.username, 'user')} className="btn-secondary !py-1.5 text-sm !text-down">
                                            <ShieldOff size={14} /> Quitar
                                        </button>
                                    ) : (
                                        <button type="button" onClick={() => handleRoleChange(user.id, user.username, 'superadmin')} className="btn-secondary !py-1.5 text-sm">
                                            <ShieldCheck size={14} /> Hacer superadmin
                                        </button>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </section>
        </div>
    );
}
