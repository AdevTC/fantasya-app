import React from 'react';
import { NavLink, Outlet, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import Logo from './Logo';
import AccountMenu from './AccountMenu';
import { useCommandPalette, paletteShortcut } from '../context/CommandPaletteContext';
import { Trophy, Rss, MessageCircle, Search, User, SoccerBall } from './icons';


// Secciones principales. `match` marca la sección activa también en sus subrutas.
const SECTIONS = [
    { to: '/dashboard', label: 'Ligas', icon: Trophy, match: ['/dashboard', '/league/'] },
    { to: '/feed', label: 'Feed', icon: Rss, match: ['/feed'] },
    { to: '/jugadores', label: 'Jugadores', icon: SoccerBall, match: ['/jugadores'] },
    { to: '/chats', label: 'Chats', icon: MessageCircle, match: ['/chats', '/chat/'] },
];

function isActive(pathname, match) {
    return match.some((prefix) => pathname === prefix || pathname.startsWith(prefix.endsWith('/') ? prefix : `${prefix}/`));
}

/** Abre el buscador rápido. En escritorio ancho se ve como un campo con su atajo. */
function SearchButton({ wide = false }) {
    const { open } = useCommandPalette();
    if (!wide) {
        return (
            <button type="button" onClick={open} className="icon-btn" aria-label="Buscar">
                <Search size={20} />
            </button>
        );
    }
    return (
        <>
            <button
                type="button"
                onClick={open}
                className="hidden lg:inline-flex items-center gap-2 h-10 w-60 pl-3 pr-2 rounded-xl border bg-surface-2 text-sm text-muted hover:text-fg hover:border-subtle transition-colors"
                aria-label="Buscar en Fantasya"
                aria-keyshortcuts="Control+K Meta+K"
            >
                <Search size={18} />
                <span className="flex-1 text-left">Buscar…</span>
                <kbd className="kbd">{paletteShortcut}</kbd>
            </button>
            <button type="button" onClick={open} className="icon-btn lg:hidden" aria-label="Buscar" title={`Buscar (${paletteShortcut})`}>
                <Search size={20} />
            </button>
        </>
    );
}

function TopNav({ pathname }) {
    return (
        <header className="hidden md:block sticky top-0 z-40 bg-surface/90 backdrop-blur border-b">
            <div className="max-w-7xl mx-auto h-16 px-6 flex items-center gap-2">
                <Logo className="mr-6" />
                <nav aria-label="Principal" className="flex items-stretch h-full gap-1 flex-1">
                    {SECTIONS.map(({ to, label, icon, match }) => {
                        const active = isActive(pathname, match);
                        return (
                            <Link
                                key={to}
                                to={to}
                                aria-current={active ? 'page' : undefined}
                                className={`inline-flex items-center gap-2 px-3.5 text-[15px] font-bold border-b-[3px] transition-colors ${active ? 'text-fg border-brand' : 'text-muted border-transparent hover:text-fg'}`}
                            >
                                {React.createElement(icon, { size: 20, weight: active ? 'fill' : undefined })}
                                {label}
                            </Link>
                        );
                    })}
                </nav>
                <SearchButton wide />
                <div className="ml-2">
                    <AccountMenu />
                </div>
            </div>
        </header>
    );
}

function MobileHeader() {
    return (
        <header className="md:hidden sticky top-0 z-40 bg-surface/90 backdrop-blur border-b">
            <div className="h-14 px-4 flex items-center gap-2">
                <Logo />
                <span className="flex-1" />
                <SearchButton />
                <AccountMenu />
            </div>
        </header>
    );
}

function BottomNav({ pathname, username }) {
    const items = [
        ...SECTIONS,
        { to: `/profile/${username}`, label: 'Perfil', icon: User, match: ['/profile/', '/edit-profile', '/achievements', '/saved-posts'] },
    ];
    return (
        <nav
            aria-label="Principal"
            className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-surface/95 backdrop-blur border-t pb-safe"
        >
            <div className="grid grid-cols-5 h-16">
                {items.map(({ to, label, icon, match }) => {
                    const active = isActive(pathname, match);
                    return (
                        <NavLink
                            key={label}
                            to={to}
                            aria-current={active ? 'page' : undefined}
                            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-bold ${active ? 'text-brand-text' : 'text-muted'}`}
                        >
                            {React.createElement(icon, { size: 22, weight: active ? 'fill' : undefined })}
                            {label}
                        </NavLink>
                    );
                })}
            </div>
        </nav>
    );
}

export default function Layout({ children }) {
    const { user, profile } = useAuth();
    const { pathname } = useLocation();

    if (!user) return children ?? <Outlet />;

    return (
        <div className="min-h-screen bg-canvas">
            <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 btn-primary">
                Saltar al contenido
            </a>
            <TopNav pathname={pathname} />
            <MobileHeader />
            <main id="contenido" className="pb-24 md:pb-10">
                {children ?? <Outlet />}
            </main>
            {profile && <BottomNav pathname={pathname} username={profile.username} />}
        </div>
    );
}
