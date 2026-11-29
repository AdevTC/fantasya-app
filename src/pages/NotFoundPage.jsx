import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Home } from '../components/icons';
import Logo from '../components/Logo';
import { usePageTitle } from '../hooks/usePageTitle';

export default function NotFoundPage() {
    usePageTitle('Página no encontrada');
    const navigate = useNavigate();
    return (
        <div className="min-h-[100dvh] bg-canvas grid place-items-center px-4">
            <div className="text-center max-w-md">
                <Logo className="justify-center mb-10" />
                <p className="num text-7xl md:text-8xl text-brand-text">404</p>
                <h1 className="heading text-3xl mt-2">Fuera de juego</h1>
                <p className="text-muted mt-2">Esta página no existe o ha cambiado de sitio.</p>
                <div className="mt-8 flex flex-col sm:flex-row gap-2 justify-center">
                    <Link to="/dashboard" className="btn-primary"><Home size={18} /> Ir a mis ligas</Link>
                    <button type="button" onClick={() => navigate(-1)} className="btn-secondary"><ArrowLeft size={18} /> Volver</button>
                </div>
            </div>
        </div>
    );
}
