import React, { useState } from 'react';
import { collection, query, where, getDocs, limit } from 'firebase/firestore';
import { db } from '../config/firebase';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { UserCog, Search, ShieldCheck, ShieldOff, RefreshCw } from '../components/icons';
import LoadingSpinner from '../components/LoadingSpinner';
import { recalculateXp, setUserAppRole } from '../services/admin-api';

export default function SuperAdminPage() {
    const [searchTerm, setSearchTerm] = useState('');
    const [searchResults, setSearchResults] = useState([]);
    const [loading, setLoading] = useState(false);
    const [searched, setSearched] = useState(false);
    const [recalculating, setRecalculating] = useState(false);

    const handleSearch = async (e) => {
        e.preventDefault();
        const cleanedSearchTerm = searchTerm.trim().toLowerCase();
        if (cleanedSearchTerm.length < 3) {
            toast.error('El término de búsqueda debe tener al menos 3 caracteres.');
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

            if (users.length === 0) {
                toast('No se encontraron usuarios con ese criterio.', { icon: '🤷‍♂️' });
            }

        } catch (error) {
            console.error("Error al buscar usuarios:", error);
            toast.error('No se pudo realizar la búsqueda.');
        } finally {
            setLoading(false);
        }
    };

    const handleRoleChange = async (userId, username, newRole) => {
        if (!window.confirm(`¿Estás seguro de que quieres ${newRole === 'superadmin' ? 'ascender' : 'revocar'} a ${username}?`)) {
            return;
        }
        const loadingToast = toast.loading('Actualizando rol...');
        try {
            await setUserAppRole(userId, newRole);
            setSearchResults(prev => prev.map(user => 
                user.id === userId ? { ...user, appRole: newRole } : user
            ));
            toast.success('Rol actualizado con éxito', { id: loadingToast });
        } catch (error) {
            console.error("Error al cambiar el rol:", error);
            toast.error('No se pudo actualizar el rol.', { id: loadingToast });
        }
    };

    const handleRecalculateXP = async () => {
        if (!window.confirm("Esta acción recalculará los puntos de experiencia para TODOS los usuarios. Puede tardar y consumir lecturas. ¿Continuar?")) return;
        setRecalculating(true);
        const loadingToast = toast.loading('Recalculando XP para todos los usuarios...');
        try {
            await recalculateXp();
            toast.success('¡XP de todos los usuarios recalculada!', { id: loadingToast });
        } catch (error) {
            console.error("Error recalculando XP:", error);
            toast.error('Hubo un error al recalcular la experiencia.', { id: loadingToast });
        } finally {
            setRecalculating(false);
        }
    };

    return (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            <div className="flex justify-between items-center mb-8">
                <h1 className="text-3xl font-bold text-fg flex items-center gap-3">
                    <UserCog size={32} />
                    Panel de Super Administración
                </h1>
                <Link to="/dashboard" className="text-deep-blue dark:text-blue-400 hover:underline font-semibold">Volver al Dashboard</Link>
            </div>

            <div className="bg-surface rounded-xl shadow-sm border dark:border-line p-6 mb-8">
                <h2 className="text-lg font-semibold text-fg mb-4">Recalcular Experiencia (XP)</h2>
                <p className="text-sm text-muted mb-4">Usa esta herramienta para asignar puntos de experiencia retroactivamente a todos los usuarios en función de sus acciones pasadas (fichajes, puntos, publicaciones, etc.).</p>
                <button onClick={handleRecalculateXP} disabled={recalculating} className="btn-secondary flex items-center gap-2">
                    <RefreshCw size={16} className={recalculating ? 'animate-spin' : ''} />
                    {recalculating ? 'Calculando...' : 'Iniciar Recálculo de XP'}
                </button>
            </div>

            <div className="bg-surface rounded-xl shadow-sm border dark:border-line p-6 mb-8">
                <h2 className="text-lg font-semibold text-fg mb-4">Buscar Usuario</h2>
                <form onSubmit={handleSearch} className="flex gap-4">
                    <input 
                        type="text" 
                        value={searchTerm} 
                        onChange={e => setSearchTerm(e.target.value)} 
                        className="input flex-grow dark:bg-surface-2 dark:border-line" 
                        placeholder="Buscar por email o nombre de usuario..."
                    />
                    <button type="submit" disabled={loading} className="btn-primary whitespace-nowrap flex items-center gap-2">
                        <Search size={18}/> {loading ? 'Buscando...' : 'Buscar'}
                    </button>
                </form>
            </div>

            {loading && <LoadingSpinner text="Cargando resultados..." />}
            
            {!loading && searched && searchResults.length === 0 && (
                <div className="text-center bg-surface p-12 rounded-xl border border-dashed dark:border-line">
                    <h3 className="text-xl font-semibold text-fg">Sin resultados</h3>
                    <p className="text-muted mt-2">No se encontró ningún usuario que coincida con tu búsqueda.</p>
                </div>
            )}

            {!loading && searchResults.length > 0 && (
                <div className="bg-surface rounded-xl shadow-sm border dark:border-line">
                    <div className="p-4 overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-surface-2">
                                <tr>
                                    <th className="p-3 text-left font-semibold text-muted">Nombre de Usuario</th>
                                    <th className="p-3 text-left font-semibold text-muted">Email</th>
                                    <th className="p-3 text-center font-semibold text-muted">Rol Actual</th>
                                    <th className="p-3 text-center font-semibold text-muted">Acciones</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y dark:divide-line">
                                {searchResults.map(user => (
                                    <tr key={user.id}>
                                        <td className="p-3 font-semibold text-fg">{user.username}</td>
                                        <td className="p-3 text-muted">{user.email}</td>
                                        <td className="p-3 text-center">
                                            <span className={`px-3 py-1 rounded-full text-xs font-bold ${user.appRole === 'superadmin' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300' : 'bg-surface-2 text-fg'}`}>
                                                {user.appRole === 'superadmin' ? 'Super Admin' : 'Usuario'}
                                            </span>
                                        </td>
                                        <td className="p-3 text-center">
                                            {user.appRole === 'superadmin' ? (
                                                <button onClick={() => handleRoleChange(user.id, user.username, 'user')} className="btn-action bg-red-500 hover:bg-red-600 flex items-center gap-1 mx-auto">
                                                    <ShieldOff size={14}/> Revocar
                                                </button>
                                            ) : (
                                                <button onClick={() => handleRoleChange(user.id, user.username, 'superadmin')} className="btn-action bg-emerald-500 hover:bg-emerald-600 flex items-center gap-1 mx-auto">
                                                   <ShieldCheck size={14}/> Ascender
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
}
