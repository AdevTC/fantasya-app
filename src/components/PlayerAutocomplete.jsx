import React, { useState, useEffect, useRef, useId, useMemo } from 'react';
import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import { db } from '../config/firebase';
import { currentEntry, positionClass, positionCode } from '../utils/players';

// El catálogo se descarga una vez y se reutiliza unos minutos entre aperturas del editor.
const CACHE_MS = 5 * 60 * 1000;
let cache = { at: 0, promise: null };

function loadPlayers() {
    if (cache.promise && Date.now() - cache.at < CACHE_MS) return cache.promise;
    cache = {
        at: Date.now(),
        promise: getDocs(query(collection(db, 'players'), orderBy('name')))
            .then((snapshot) => snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })))
            .catch((error) => {
                cache = { at: 0, promise: null };
                throw error;
            }),
    };
    return cache.promise;
}

const normalize = (text = '') => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default function PlayerAutocomplete({ onPlayerSelect, initialValue = '' }) {
    const [inputValue, setInputValue] = useState(initialValue);
    const [allPlayers, setAllPlayers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [open, setOpen] = useState(false);
    const [highlight, setHighlight] = useState(0);
    const wrapperRef = useRef(null);
    const listId = useId();

    useEffect(() => { setInputValue(initialValue || ''); }, [initialValue]);

    useEffect(() => {
        let cancelled = false;
        loadPlayers()
            .then((players) => { if (!cancelled) setAllPlayers(players); })
            .catch((error) => console.error('Error cargando jugadores:', error))
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, []);

    useEffect(() => {
        const onPointer = (event) => {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target)) setOpen(false);
        };
        document.addEventListener('mousedown', onPointer);
        return () => document.removeEventListener('mousedown', onPointer);
    }, []);

    const suggestions = useMemo(() => {
        const needle = normalize(inputValue.trim());
        if (needle.length < 2) return [];
        return allPlayers.filter((player) => normalize(player.name).includes(needle)).slice(0, 30);
    }, [allPlayers, inputValue]);

    const select = (player) => {
        setInputValue(player.name);
        onPlayerSelect(player);
        setOpen(false);
    };

    const onKeyDown = (event) => {
        if (!open || suggestions.length === 0) return;
        if (event.key === 'ArrowDown') {
            event.preventDefault();
            setHighlight((h) => (h + 1) % suggestions.length);
        } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setHighlight((h) => (h - 1 + suggestions.length) % suggestions.length);
        } else if (event.key === 'Enter') {
            event.preventDefault();
            select(suggestions[highlight]);
        } else if (event.key === 'Escape') {
            event.stopPropagation();
            setOpen(false);
        }
    };

    const showList = open && suggestions.length > 0;

    return (
        <div ref={wrapperRef} className="relative">
            <input
                type="text"
                role="combobox"
                aria-expanded={showList}
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={showList ? `${listId}-${highlight}` : undefined}
                value={inputValue}
                onChange={(e) => {
                    setInputValue(e.target.value);
                    setHighlight(0);
                    setOpen(true);
                }}
                onFocus={() => setOpen(true)}
                onKeyDown={onKeyDown}
                placeholder={loading ? 'Cargando jugadores…' : 'Escribe al menos 2 letras'}
                className="input"
                disabled={loading}
            />
            {showList && (
                <ul id={listId} role="listbox" className="absolute z-20 w-full card mt-1 max-h-60 overflow-y-auto shadow-xl py-1">
                    {suggestions.map((player, index) => {
                        const code = positionCode(currentEntry(player.positionHistory)?.position);
                        const team = currentEntry(player.teamHistory)?.teamName;
                        return (
                            <li
                                key={player.id}
                                id={`${listId}-${index}`}
                                role="option"
                                aria-selected={index === highlight}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => select(player)}
                                onMouseEnter={() => setHighlight(index)}
                                className={`flex items-center gap-3 px-3 py-2 cursor-pointer ${index === highlight ? 'bg-surface-2' : ''}`}
                            >
                                {code && <span className={positionClass(code)}>{code}</span>}
                                <span className="font-semibold text-fg flex-1 truncate">{player.name}</span>
                                {team && <span className="text-xs text-muted truncate">{team}</span>}
                            </li>
                        );
                    })}
                </ul>
            )}
            {open && !loading && inputValue.trim().length >= 2 && suggestions.length === 0 && (
                <p className="absolute z-20 w-full card mt-1 px-3 py-2 text-sm text-muted">Ningún jugador con ese nombre en el catálogo.</p>
            )}
        </div>
    );
}
