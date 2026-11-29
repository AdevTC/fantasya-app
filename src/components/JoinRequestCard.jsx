import React from 'react';
import { Link } from 'react-router-dom';
import Avatar from './Avatar';
import { Clock, Check, X, MessageCircle } from './icons';

function formatDate(timestamp) {
    if (!timestamp) return '';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export default function JoinRequestCard({ request, onApprove, onReject, userProfile, processing }) {
    return (
        <article className="flex items-start gap-3 sm:gap-4 p-4 rounded-xl border">
            <Avatar src={userProfile?.photoURL} name={request.username} size="lg" />
            <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                    <h4 className="font-bold text-fg truncate">{request.username}</h4>
                    {request.createdAt && (
                        <span className="flex items-center gap-1 text-xs text-muted"><Clock size={12} />{formatDate(request.createdAt)}</span>
                    )}
                </div>
                <p className="text-sm text-muted mt-0.5">Equipo: <span className="font-semibold text-fg">{request.teamName}</span></p>
                {request.message && (
                    <p className="sub px-3 py-2 mt-2 text-sm text-fg">“{request.message}”</p>
                )}
                <div className="flex flex-wrap items-center gap-2 mt-3">
                    <button type="button" onClick={() => onApprove(request)} disabled={processing} className="btn-primary !py-1.5 !px-4 text-sm">
                        <Check size={16} /> Aceptar
                    </button>
                    <button type="button" onClick={() => onReject(request)} disabled={processing} className="btn-secondary !py-1.5 !px-4 text-sm">
                        <X size={16} /> Rechazar
                    </button>
                    {request.chatId && (
                        <Link to={`/chat/${request.chatId}`} className="icon-btn" aria-label="Abrir el chat de la solicitud" title="Abrir chat">
                            <MessageCircle size={18} />
                        </Link>
                    )}
                </div>
            </div>
        </article>
    );
}
