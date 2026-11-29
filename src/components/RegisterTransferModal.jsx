import React, { useState, useEffect, useRef } from 'react';
import { db } from '../config/firebase';
import { collection, doc, updateDoc } from 'firebase/firestore';
import { v4 as uuidv4 } from 'uuid';
import toast from 'react-hot-toast';
import PlayerAutocomplete from './PlayerAutocomplete';
import Modal from './Modal';
import { Repeat } from './icons';
import { useAuth } from '../hooks/useAuth';
import { createTransfer } from '../services/content-api';
import {
    getTransferSessionIdentity,
    parseSpanishPrice,
} from '../services/content-client-helpers';

export default function RegisterTransferModal({ isOpen, onClose, league, season, onTransferRegistered, existingTransfer }) {
    const { user } = useAuth();
    const [player, setPlayer] = useState(null);
    const [price, setPrice] = useState('');
    const [buyerId, setBuyerId] = useState('');
    const [sellerId, setSellerId] = useState('market');
    const [transferType, setTransferType] = useState('puja');
    const [loading, setLoading] = useState(false);
    const [date, setDate] = useState('');
    const [time, setTime] = useState('');
    const operationIdRef = useRef(null);
    const pendingAttemptRef = useRef(null);
    const submissionInFlightRef = useRef(false);
    const sessionIdentityRef = useRef(null);

    useEffect(() => {
        const nextIdentity = getTransferSessionIdentity({
            isOpen,
            league,
            season,
            existingTransfer,
            user,
        });
        if (nextIdentity === null) {
            sessionIdentityRef.current = null;
            operationIdRef.current = null;
            pendingAttemptRef.current = null;
            return;
        }
        if (!season?.members || !league?.id || !season?.id || !user?.uid) return;
        if (sessionIdentityRef.current === nextIdentity) return;

        sessionIdentityRef.current = nextIdentity;

        if (existingTransfer) {
            // MODO EDICIÓN: Cargar datos del fichaje existente
            setPlayer({ name: existingTransfer.playerName, id: existingTransfer.playerId });
            setPrice(String(existingTransfer.price).replace('.', ',')); // Usar coma para la UI
            setBuyerId(existingTransfer.buyerId);
            setSellerId(existingTransfer.sellerId);
            setTransferType(existingTransfer.type);
            if (existingTransfer.timestamp) {
                const existingDate = existingTransfer.timestamp.toDate();
                setDate(existingDate.toISOString().split('T')[0]);
                setTime(existingDate.toTimeString().slice(0, 5));
            }
        } else {
            // MODO CREACIÓN: Resetear a valores por defecto
            const now = new Date();
            setPlayer(null);
            setPrice('');
            // **CORRECCIÓN CLAVE**: El comprador por defecto es el usuario actual, no el primero de la lista.
            setBuyerId(user.uid);
            setSellerId('market');
            setTransferType('puja');
            setDate(now.toISOString().split('T')[0]);
            setTime(now.toTimeString().slice(0, 5));
        }
        operationIdRef.current = null;
        pendingAttemptRef.current = null;
    }, [isOpen, league, existingTransfer, season, user]);

    // Esta lógica de negocio se mantiene como la tenías
    useEffect(() => {
        if (transferType === 'puja') {
            setSellerId('market');
        }
        if (buyerId === 'market') {
            setTransferType('acuerdo');
        }
    }, [transferType, buyerId]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (submissionInFlightRef.current) return;
        if (!player || !price || !buyerId || !sellerId || !date || !time) {
            toast.error("Debes seleccionar un jugador de la lista y rellenar todos los campos.");
            return;
        }
        if (buyerId === sellerId && buyerId !== 'market') {
            toast.error("El comprador y el vendedor no pueden ser el mismo.");
            return;
        }
        const parsedPrice = parseSpanishPrice(price);
        if (parsedPrice === null) {
            toast.error("El precio debe ser un número válido y no negativo.");
            return;
        }

        const combinedDateTime = new Date(`${date}T${time}`);
        if (isNaN(combinedDateTime.getTime())) {
            toast.error("La fecha o la hora no son válidas.");
            return;
        }

        const transferData = {
            playerId: player.id,
            playerName: player.name,
            price: parsedPrice,
            buyerId,
            buyerName: buyerId === 'market' ? 'Mercado' : season.members[buyerId]?.teamName,
            sellerId,
            sellerName: sellerId === 'market' ? 'Mercado' : season.members[sellerId]?.teamName,
            type: transferType,
            timestamp: combinedDateTime,
        };
        let creationPayload = null;
        if (!existingTransfer) {
            creationPayload = {
                leagueId: league.id,
                seasonId: season.id,
                playerId: player.id,
                playerName: player.name,
                price: parsedPrice,
                buyerId,
                sellerId,
                type: transferType,
                timestamp: combinedDateTime.toISOString(),
            };
            const fingerprint = JSON.stringify(creationPayload);
            if (pendingAttemptRef.current?.fingerprint !== fingerprint) {
                operationIdRef.current = uuidv4();
                pendingAttemptRef.current = { fingerprint, payload: creationPayload };
            } else {
                creationPayload = pendingAttemptRef.current.payload;
            }
            operationIdRef.current ||= uuidv4();
        }

        submissionInFlightRef.current = true;
        setLoading(true);
        const loadingToast = toast.loading(existingTransfer ? 'Actualizando fichaje...' : 'Registrando fichaje...');

        try {
            const basePath = collection(db, 'leagues', league.id, 'seasons', season.id, 'transfers');
            if (existingTransfer) {
                const transferRef = doc(basePath, existingTransfer.id);
                await updateDoc(transferRef, transferData);
                toast.success('Fichaje actualizado correctamente', { id: loadingToast });
            } else {
                await createTransfer({
                    operationId: operationIdRef.current,
                    ...creationPayload,
                });
                operationIdRef.current = null;
                pendingAttemptRef.current = null;
                toast.success('Fichaje registrado correctamente', { id: loadingToast });
            }
            onTransferRegistered();
            onClose();
        } catch (error) {
            console.error("Error al registrar el fichaje:", error);
            toast.error("No se pudo completar la operación.", { id: loadingToast });
        } finally {
            submissionInFlightRef.current = false;
            setLoading(false);
        }
    };

    const handleClose = () => {
        if (submissionInFlightRef.current) return;
        sessionIdentityRef.current = null;
        operationIdRef.current = null;
        pendingAttemptRef.current = null;
        onClose();
    };

    const memberOptions = season ? Object.entries(season.members).map(([uid, member]) => <option key={uid} value={uid}>{member.teamName}</option>) : null;

    return (
        <Modal
            isOpen={isOpen}
            onClose={loading ? undefined : handleClose}
            closeOnBackdrop={!loading}
            title={existingTransfer ? 'Editar fichaje' : 'Registrar fichaje'}
            icon={<Repeat size={20} />}
            size="lg"
        >
            {season ? (
                <form onSubmit={handleSubmit}>
                    <fieldset disabled={loading} className="space-y-4 min-w-0 border-0 p-0 m-0 disabled:pointer-events-none">
                        <div>
                            <label className="label">Jugador</label>
                            <PlayerAutocomplete onPlayerSelect={setPlayer} initialValue={player?.name} />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="label" htmlFor="transfer-date">Fecha</label>
                                <input id="transfer-date" type="date" value={date} onChange={e => setDate(e.target.value)} className="input" />
                            </div>
                            <div>
                                <label className="label" htmlFor="transfer-time">Hora</label>
                                <input id="transfer-time" type="time" value={time} onChange={e => setTime(e.target.value)} className="input" />
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="label" htmlFor="transfer-seller">Vende</label>
                                <select id="transfer-seller" value={sellerId} onChange={e => setSellerId(e.target.value)} className="input" disabled={transferType === 'puja'}>
                                    <option value="market">Mercado</option>
                                    {memberOptions}
                                </select>
                            </div>
                            <div>
                                <label className="label" htmlFor="transfer-buyer">Compra</label>
                                <select id="transfer-buyer" value={buyerId} onChange={e => setBuyerId(e.target.value)} className="input">
                                    <option value="market">Mercado</option>
                                    {memberOptions}
                                </select>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="label" htmlFor="transfer-price">Precio (€)</label>
                                <input id="transfer-price" type="text" inputMode="decimal" value={price} onChange={e => setPrice(e.target.value)} className="input" placeholder="12.500.000" />
                            </div>
                            <div>
                                <label className="label" htmlFor="transfer-type">Método</label>
                                <select id="transfer-type" value={transferType} onChange={e => setTransferType(e.target.value)} className="input" disabled={buyerId === 'market'}>
                                    <option value="puja">Puja</option>
                                    <option value="clausulazo">Clausulazo</option>
                                    <option value="acuerdo">Acuerdo</option>
                                </select>
                            </div>
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" onClick={handleClose} disabled={loading} className="btn-secondary">Cancelar</button>
                            <button type="submit" disabled={loading} className="btn-primary">{loading ? 'Guardando...' : (existingTransfer ? 'Guardar cambios' : 'Registrar')}</button>
                        </div>
                    </fieldset>
                </form>
            ) : (
                <p className="text-muted">Cargando la temporada...</p>
            )}
        </Modal>
    );
}
