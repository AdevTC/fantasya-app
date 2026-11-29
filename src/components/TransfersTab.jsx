import React, { useState, useEffect, useMemo } from 'react';
import { collection, query, orderBy, onSnapshot, doc, deleteDoc } from 'firebase/firestore';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { db } from '../config/firebase';
import RegisterTransferModal from './RegisterTransferModal';
import { Edit, Trash2, ChevronLeft, ChevronRight, Filter, Plus, Repeat } from './icons';
import { formatCurrency } from '../utils/helpers';
import TransferStats from './TransferStats';
import LoadingSpinner from './LoadingSpinner';
import EmptyState from './EmptyState';

const METHOD_PILL = {
    puja: 'pill pill-up',
    clausulazo: 'pill pill-gold',
    acuerdo: 'pill pill-cyan',
};

const lower = (value) => String(value || '').toLowerCase();

function TeamName({ name, username }) {
    if (username) return <Link to={`/profile/${username}`} className="font-semibold text-fg hover:underline">{name}</Link>;
    return <span className="font-semibold text-fg">{name}</span>;
}

function TransferRow({ transfer, members, onEdit, onDelete, canManage }) {
    const buyer = members[transfer.buyerId];
    const seller = members[transfer.sellerId];
    const method = lower(transfer.type);
    return (
        <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5">
            <span className={`${METHOD_PILL[method] || 'pill pill-muted'} min-w-[5.5rem] justify-center capitalize`}>{transfer.type || 'Fichaje'}</span>
            <div className="flex-1 min-w-[12rem]">
                <p className="font-bold text-fg">{transfer.playerName}</p>
                <p className="text-sm text-muted">
                    {transfer.sellerId === 'market'
                        ? <span>Mercado</span>
                        : <TeamName name={transfer.sellerName} username={!seller?.isPlaceholder && seller?.username} />}
                    {' → '}
                    <TeamName name={transfer.buyerName} username={!buyer?.isPlaceholder && buyer?.username} />
                </p>
            </div>
            <div className="text-right">
                <p className="num text-xl">{formatCurrency(transfer.price)}</p>
                {transfer.timestamp && (
                    <p className="text-xs text-muted">{formatDistanceToNow(transfer.timestamp.toDate(), { addSuffix: true, locale: es })}</p>
                )}
            </div>
            {canManage && (
                <div className="flex gap-1">
                    <button type="button" onClick={() => onEdit(transfer)} className="icon-btn" aria-label={`Editar el fichaje de ${transfer.playerName}`}><Edit size={18} /></button>
                    <button type="button" onClick={() => onDelete(transfer.id)} className="icon-btn hover:!text-down" aria-label={`Borrar el fichaje de ${transfer.playerName}`}><Trash2 size={18} /></button>
                </div>
            )}
        </li>
    );
}

export default function TransfersTab({ league, season, userRole }) {
    const [allTransfers, setAllTransfers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingTransfer, setEditingTransfer] = useState(null);
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(20);
    const [view, setView] = useState('history');
    const [showFilters, setShowFilters] = useState(false);

    const [filterUser1, setFilterUser1] = useState('');
    const [filterUser2, setFilterUser2] = useState('');
    const [filterType, setFilterType] = useState('');
    const [filterPlayer, setFilterPlayer] = useState('');
    const [filterMinCost, setFilterMinCost] = useState('');
    const [filterMaxCost, setFilterMaxCost] = useState('');
    const [filterTransferMethod, setFilterTransferMethod] = useState('');

    useEffect(() => {
        if (!league || !season) return undefined;
        const transfersRef = collection(db, 'leagues', league.id, 'seasons', season.id, 'transfers');
        return onSnapshot(query(transfersRef, orderBy('timestamp', 'desc')), (snapshot) => {
            setAllTransfers(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
            setLoading(false);
        }, (error) => {
            console.error('Error al obtener los fichajes:', error);
            setLoading(false);
        });
    }, [league.id, season.id]); // eslint-disable-line react-hooks/exhaustive-deps

    const handleDeleteTransfer = async (transferId) => {
        if (!window.confirm('¿Borrar este fichaje? No se puede deshacer.')) return;
        const loadingToast = toast.loading('Borrando fichaje...');
        try {
            await deleteDoc(doc(db, 'leagues', league.id, 'seasons', season.id, 'transfers', transferId));
            toast.success('Fichaje borrado', { id: loadingToast });
        } catch (error) {
            console.error('Error borrando fichaje:', error);
            toast.error('No se pudo borrar el fichaje.', { id: loadingToast });
        }
    };

    const teamNames = useMemo(() => {
        const names = new Set(['Mercado']);
        allTransfers.forEach((t) => {
            if (t.buyerName) names.add(t.buyerName);
            if (t.sellerName) names.add(t.sellerName);
        });
        return [...names].sort((a, b) => a.localeCompare(b, 'es'));
    }, [allTransfers]);

    const filteredTransfers = useMemo(() => allTransfers.filter((t) => {
        const buyer = lower(t.buyerName);
        const seller = lower(t.sellerName);
        const u1 = lower(filterUser1);
        const u2 = lower(filterUser2);

        if (u1 && u2) {
            if (!((buyer === u1 && seller === u2) || (buyer === u2 && seller === u1))) return false;
        } else if (u1) {
            if (buyer !== u1 && seller !== u1) return false;
            // Compra/venta solo tiene sentido desde el punto de vista de un equipo.
            if (filterType === 'compra' && buyer !== u1) return false;
            if (filterType === 'venta' && seller !== u1) return false;
        }
        if (filterTransferMethod && lower(t.type) !== filterTransferMethod) return false;
        if (filterPlayer && !lower(t.playerName).includes(lower(filterPlayer))) return false;
        if (filterMinCost !== '' && Number(t.price) < Number(filterMinCost)) return false;
        if (filterMaxCost !== '' && Number(t.price) > Number(filterMaxCost)) return false;
        return true;
    }), [allTransfers, filterUser1, filterUser2, filterType, filterTransferMethod, filterPlayer, filterMinCost, filterMaxCost]);

    // Al cambiar los filtros se vuelve a la primera página (antes podía quedarse en una vacía).
    useEffect(() => { setCurrentPage(1); }, [filterUser1, filterUser2, filterType, filterTransferMethod, filterPlayer, filterMinCost, filterMaxCost, itemsPerPage]);

    const totalPages = Math.max(1, Math.ceil(filteredTransfers.length / itemsPerPage));
    const page = Math.min(currentPage, totalPages);
    const currentTransfers = filteredTransfers.slice((page - 1) * itemsPerPage, page * itemsPerPage);
    const activeFilters = [filterUser1, filterUser2, filterType, filterTransferMethod, filterPlayer, filterMinCost, filterMaxCost].filter(Boolean).length;

    const clearFilters = () => {
        setFilterUser1(''); setFilterUser2(''); setFilterType(''); setFilterTransferMethod('');
        setFilterPlayer(''); setFilterMinCost(''); setFilterMaxCost('');
    };

    if (loading) return <LoadingSpinner text="Cargando fichajes..." />;

    return (
        <div className="space-y-5">
            <RegisterTransferModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                league={league}
                season={season}
                onTransferRegistered={() => {}}
                existingTransfer={editingTransfer}
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="seg" role="tablist" aria-label="Vista del mercado">
                    <button type="button" role="tab" aria-selected={view === 'history'} onClick={() => setView('history')} className={`seg-item ${view === 'history' ? 'seg-item-active' : ''}`}>Movimientos</button>
                    <button type="button" role="tab" aria-selected={view === 'stats'} onClick={() => setView('stats')} className={`seg-item ${view === 'stats' ? 'seg-item-active' : ''}`}>Balance y estadísticas</button>
                </div>
                {userRole === 'admin' && (
                    <button type="button" onClick={() => { setEditingTransfer(null); setIsModalOpen(true); }} className="btn-primary">
                        <Plus size={18} /> Registrar fichaje
                    </button>
                )}
            </div>

            {view === 'stats' ? (
                <TransferStats transfers={allTransfers} members={season.members} />
            ) : allTransfers.length === 0 ? (
                <EmptyState icon={Repeat} title="Sin fichajes todavía" description={userRole === 'admin' ? 'Registra las compras, ventas y cláusulas de la liga para ver balances y estadísticas.' : 'Cuando el admin registre fichajes aparecerán aquí.'} />
            ) : (
                <section className="card p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <h2 className="heading text-2xl">Movimientos <span className="text-muted text-lg">· {filteredTransfers.length}</span></h2>
                        <div className="flex items-center gap-2">
                            {activeFilters > 0 && <button type="button" onClick={clearFilters} className="btn-ghost !py-1.5 text-sm">Quitar filtros</button>}
                            <button type="button" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters} className={`chip ${activeFilters ? 'chip-active' : ''}`}>
                                <Filter size={14} /> Filtros{activeFilters ? ` · ${activeFilters}` : ''}
                            </button>
                        </div>
                    </div>

                    {showFilters && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4 p-4 sub">
                            <div>
                                <label htmlFor="userFilter1" className="label">Equipo</label>
                                <select id="userFilter1" value={filterUser1} onChange={(e) => setFilterUser1(e.target.value)} className="input">
                                    <option value="">Todos</option>
                                    {teamNames.map((name) => <option key={name} value={name}>{name}</option>)}
                                </select>
                            </div>
                            <div>
                                <label htmlFor="userFilter2" className="label">Con</label>
                                <select id="userFilter2" value={filterUser2} onChange={(e) => setFilterUser2(e.target.value)} className="input" disabled={!filterUser1}>
                                    <option value="">Cualquiera</option>
                                    {teamNames.filter((n) => n !== filterUser1).map((name) => <option key={name} value={name}>{name}</option>)}
                                </select>
                            </div>
                            <div>
                                <label htmlFor="typeFilter" className="label">Operación</label>
                                <select id="typeFilter" value={filterType} onChange={(e) => setFilterType(e.target.value)} className="input" disabled={!filterUser1 || Boolean(filterUser2)} title={!filterUser1 ? 'Elige antes un equipo' : undefined}>
                                    <option value="">Compras y ventas</option>
                                    <option value="compra">Solo compras</option>
                                    <option value="venta">Solo ventas</option>
                                </select>
                            </div>
                            <div>
                                <label htmlFor="transferMethodFilter" className="label">Método</label>
                                <select id="transferMethodFilter" value={filterTransferMethod} onChange={(e) => setFilterTransferMethod(e.target.value)} className="input">
                                    <option value="">Todos</option>
                                    <option value="puja">Puja</option>
                                    <option value="clausulazo">Clausulazo</option>
                                    <option value="acuerdo">Acuerdo</option>
                                </select>
                            </div>
                            <div className="sm:col-span-2">
                                <label htmlFor="playerFilter" className="label">Jugador</label>
                                <input id="playerFilter" type="search" value={filterPlayer} onChange={(e) => setFilterPlayer(e.target.value)} placeholder="Nombre del jugador" className="input" />
                            </div>
                            <div>
                                <label htmlFor="minCost" className="label">Precio mínimo</label>
                                <input id="minCost" type="number" inputMode="numeric" value={filterMinCost} onChange={(e) => setFilterMinCost(e.target.value)} className="input" />
                            </div>
                            <div>
                                <label htmlFor="maxCost" className="label">Precio máximo</label>
                                <input id="maxCost" type="number" inputMode="numeric" value={filterMaxCost} onChange={(e) => setFilterMaxCost(e.target.value)} className="input" />
                            </div>
                        </div>
                    )}

                    {currentTransfers.length > 0 ? (
                        <ul className="divide-y mt-2">
                            {currentTransfers.map((t) => (
                                <TransferRow
                                    key={t.id}
                                    transfer={t}
                                    members={season.members}
                                    canManage={userRole === 'admin'}
                                    onEdit={(transfer) => { setEditingTransfer(transfer); setIsModalOpen(true); }}
                                    onDelete={handleDeleteTransfer}
                                />
                            ))}
                        </ul>
                    ) : (
                        <p className="text-center text-muted py-10">Ningún fichaje cumple esos filtros.</p>
                    )}

                    {filteredTransfers.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 mt-2 border-t text-sm text-muted">
                            <label className="flex items-center gap-2">
                                Mostrar
                                <select value={itemsPerPage} onChange={(e) => setItemsPerPage(Number(e.target.value))} className="input !py-1 !px-2 !w-auto">
                                    <option value={10}>10</option>
                                    <option value={20}>20</option>
                                    <option value={50}>50</option>
                                </select>
                            </label>
                            {totalPages > 1 && (
                                <div className="flex items-center gap-1">
                                    <button type="button" onClick={() => setCurrentPage(Math.max(1, page - 1))} disabled={page === 1} className="icon-btn" aria-label="Página anterior"><ChevronLeft size={20} /></button>
                                    <span>Página <b className="text-fg">{page}</b> de <b className="text-fg">{totalPages}</b></span>
                                    <button type="button" onClick={() => setCurrentPage(Math.min(totalPages, page + 1))} disabled={page === totalPages} className="icon-btn" aria-label="Página siguiente"><ChevronRight size={20} /></button>
                                </div>
                            )}
                        </div>
                    )}
                </section>
            )}
        </div>
    );
}
