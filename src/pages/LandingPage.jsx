import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Info, Trophy, BarChart2, Repeat, Target, Users, MessageSquare } from '../components/icons';
import InfoModal from '../components/InfoModal';
import Logo from '../components/Logo';
import { usePageTitle } from '../hooks/usePageTitle';

const FEATURES = [
    { icon: Trophy, title: 'Clasificación y jornadas', text: 'Mete los puntos de cada jornada y la tabla, los podios y las rachas se calculan solos.' },
    { icon: BarChart2, title: 'Estadísticas de verdad', text: 'Evolución, regularidad, mejores y peores jornadas, cara a cara entre rivales e histórico de temporadas.' },
    { icon: Repeat, title: 'Mercado', text: 'Registra pujas, clausulazos y acuerdos. Ve quién gasta más y quién hace mejores negocios.' },
    { icon: Target, title: 'Porra', text: 'Cada uno apuesta la clasificación final antes de la fecha límite. Nadie ve las demás hasta el cierre.' },
    { icon: Users, title: 'Palmarés', text: 'Trofeos al acabar la temporada, retos de jornada y un salón de la fama que no se borra.' },
    { icon: MessageSquare, title: 'Feed y chats', text: 'Pique sano: publica, comenta y habla por privado con los de tu liga.' },
];

// Vista previa ilustrativa (datos de ejemplo).
const PREVIEW = [
    { team: 'Los Galácticos', pts: 1284, last: [62, 71, 48] },
    { team: 'Rayo Fantasma', pts: 1251, last: [55, 80, 66] },
    { team: 'Atlético Bar', pts: 1199, last: [40, 59, 73] },
    { team: 'Sporting de Sofá', pts: 1150, last: [38, 44, 61] },
];

function PreviewCard() {
    return (
        <div className="card p-4 sm:p-5 w-full max-w-md shadow-xl" aria-label="Ejemplo de clasificación">
            <div className="flex items-center justify-between">
                <p className="heading text-xl">Clasificación</p>
                <span className="pill pill-brand">Jornada 14</span>
            </div>
            <ol className="mt-3 divide-y">
                {PREVIEW.map((row, index) => (
                    <li key={row.team} className="flex items-center gap-3 py-2.5">
                        <span className={`rank ${index < 3 ? `rank-${index + 1}` : ''}`}>{index + 1}</span>
                        <span className="flex-1 font-bold text-fg truncate">{row.team}</span>
                        <span className="hidden sm:flex gap-1">
                            {row.last.map((p, i) => <span key={i} className={`pt ${p >= 70 ? 'pt-top' : p >= 55 ? 'pt-high' : p >= 45 ? 'pt-mid' : 'pt-low'}`}>{p}</span>)}
                        </span>
                        <span className="num text-lg text-fg w-14 text-right">{row.pts.toLocaleString('es-ES')}</span>
                    </li>
                ))}
            </ol>
        </div>
    );
}

export default function LandingPage() {
    usePageTitle('Tu liga fantasy');
    const [isInfoModalOpen, setIsInfoModalOpen] = useState(false);

    return (
        <>
            <InfoModal isOpen={isInfoModalOpen} onClose={() => setIsInfoModalOpen(false)} />
            <div className="min-h-[100dvh] bg-canvas text-fg">
                <header className="sticky top-0 z-40 bg-canvas/85 backdrop-blur border-b">
                    <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
                        <Logo to="/" />
                        <div className="flex items-center gap-1 sm:gap-2">
                            <button type="button" onClick={() => setIsInfoModalOpen(true)} className="icon-btn" aria-label="Qué es Fantasya">
                                <Info size={20} />
                            </button>
                            <Link to="/login" className="btn-ghost hidden sm:inline-flex">Entrar</Link>
                            <Link to="/login" className="btn-primary !py-2">Crear cuenta</Link>
                        </div>
                    </div>
                </header>

                <main>
                    <section className="relative overflow-hidden border-b">
                        <div aria-hidden="true" className="pointer-events-none absolute -left-32 top-1/2 -translate-y-1/2 w-[30rem] h-[30rem] rounded-full border-2 border-line" />
                        <div aria-hidden="true" className="pointer-events-none absolute left-[14.9rem] inset-y-0 w-0.5 bg-line" />
                        <div className="relative max-w-6xl mx-auto px-4 py-14 md:py-24 grid lg:grid-cols-2 gap-10 items-center">
                            <div>
                                <p className="eyebrow">Para ligas fantasy entre amigos</p>
                                <h1 className="font-display font-bold uppercase text-5xl sm:text-6xl md:text-7xl leading-[0.92] mt-3">
                                    Tu liga fantasy, <span className="text-brand-text">con todos los números</span>
                                </h1>
                                <p className="text-lg text-muted mt-5 max-w-xl">
                                    Lleva la clasificación, las jornadas, el mercado y la porra de tu liga en un solo sitio, y descubre estadísticas que la app oficial no te enseña.
                                </p>
                                <div className="mt-8 flex flex-wrap gap-2">
                                    <Link to="/login" className="btn-primary !px-6 !py-3 text-base">Crear mi liga</Link>
                                    <Link to="/login" className="btn-secondary !px-6 !py-3 text-base">Tengo un código</Link>
                                </div>
                            </div>
                            <div className="flex justify-center lg:justify-end">
                                <PreviewCard />
                            </div>
                        </div>
                    </section>

                    <section className="max-w-6xl mx-auto px-4 py-14 md:py-20">
                        <h2 className="heading text-3xl md:text-4xl">Qué puedes hacer</h2>
                        <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {FEATURES.map(({ icon, title, text }) => (
                                <article key={title} className="card p-5">
                                    <span className="grid place-items-center w-11 h-11 rounded-xl bg-brand-soft text-brand-text">{React.createElement(icon, { size: 22 })}</span>
                                    <h3 className="font-bold text-lg mt-3">{title}</h3>
                                    <p className="text-muted mt-1">{text}</p>
                                </article>
                            ))}
                        </div>
                    </section>
                </main>

                <footer className="border-t">
                    <div className="max-w-6xl mx-auto px-4 py-6 flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
                        <p>© {new Date().getFullYear()} Fantasya</p>
                        <p>No está afiliada a LaLiga ni a LaLiga Fantasy.</p>
                    </div>
                </footer>
            </div>
        </>
    );
}
