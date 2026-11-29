import React, { useState, useEffect } from 'react';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db, auth } from '../config/firebase';
import toast from 'react-hot-toast';
import { joinSeasonByInviteCode } from '../services/league-api';
import Modal from './Modal';
import { KeyRound } from './icons';

export default function JoinLeagueModal({ isOpen, onClose, onLeagueJoined }) {
  const [step, setStep] = useState(1);
  const [inviteCode, setInviteCode] = useState('');
  const [teamName, setTeamName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [leagueToJoin, setLeagueToJoin] = useState(null);
  const [seasonToJoin, setSeasonToJoin] = useState(null);
  const [unclaimedTeams, setUnclaimedTeams] = useState([]);
  const [joinOption, setJoinOption] = useState('claim');
  const [selectedClaim, setSelectedClaim] = useState('');

  const resetState = () => {
    setStep(1); setInviteCode(''); setTeamName(''); setError(''); setLeagueToJoin(null); setSeasonToJoin(null);
    setUnclaimedTeams([]); setJoinOption('claim'); setSelectedClaim('');
  };

  const handleFindLeague = async (e) => {
    e.preventDefault();
    if (!inviteCode.trim()) { setError('Debes rellenar el código.'); return; }
    setLoading(true); setError('');

    try {
      const code = inviteCode.trim().toUpperCase();
      const allLeaguesSnapshot = await getDocs(collection(db, 'leagues'));
      const matches = await Promise.all(allLeaguesSnapshot.docs.map(async (leagueDoc) => {
        const seasonSnapshot = await getDocs(query(
          collection(db, 'leagues', leagueDoc.id, 'seasons'),
          where('inviteCode', '==', code),
        ));
        if (seasonSnapshot.empty) return null;
        const seasonDoc = seasonSnapshot.docs[0];
        return {
          league: { id: leagueDoc.id, ...leagueDoc.data() },
          season: { id: seasonDoc.id, ...seasonDoc.data() },
        };
      }));
      const match = matches.find(Boolean);
      const foundLeague = match?.league || null;
      const foundSeason = match?.season || null;

      if (!foundLeague || !foundSeason) throw new Error('No hay ninguna temporada con ese código. Revisa que esté bien escrito.');

      if (foundSeason.members[auth.currentUser.uid]) throw new Error("Ya eres miembro de esta temporada.");

      const availableTeams = Object.entries(foundSeason.members)
        .filter(([, member]) => member.isPlaceholder)
        .map(([id, member]) => ({ id, teamName: member.teamName }));

      setUnclaimedTeams(availableTeams);
      if (availableTeams.length > 0) {
        setSelectedClaim(availableTeams[0].id);
        setJoinOption('claim');
      } else {
        setJoinOption('create');
      }
      setLeagueToJoin(foundLeague);
      setSeasonToJoin(foundSeason);
      setStep(2);

    } catch (err) {
      setError(err.message);
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleJoinLeague = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const user = auth.currentUser;
      if (!user) throw new Error("Usuario no autenticado.");

      if (joinOption === 'claim' && !selectedClaim) {
        throw new Error("Debes seleccionar un equipo para reclamar.");
      }
      const result = await joinSeasonByInviteCode({
        leagueId: leagueToJoin.id,
        seasonId: seasonToJoin.id,
        inviteCode,
        ...(joinOption === 'claim'
          ? { mode: 'claim', placeholderId: selectedClaim }
          : { mode: 'create', teamName }),
      });

      toast.success(result.alreadyMember
        ? `Ya pertenecías a la temporada "${seasonToJoin.name}".`
        : `Te has unido a "${seasonToJoin.name}"`);
      onLeagueJoined?.({ leagueId: leagueToJoin.id, seasonId: seasonToJoin.id });
      onClose();

    } catch (err) {
      setError(err.message);
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { if (!isOpen) resetState(); }, [isOpen]);

  const optionClass = (active) => `flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${active ? 'border-brand bg-brand-soft/50' : 'hover:bg-surface-2'}`;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Unirse a una liga" icon={<KeyRound size={20} />} size="md">
      {step === 1 && (
        <form onSubmit={handleFindLeague} className="space-y-4">
          <div>
            <label className="label" htmlFor="invite-code">Código de invitación</label>
            <input
              id="invite-code"
              type="text"
              autoFocus
              autoComplete="off"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              className="input uppercase tracking-widest font-mono text-lg"
              placeholder="ABC123"
            />
            <p className="text-xs text-muted mt-2">Te lo pasa el administrador de la liga.</p>
          </div>
          {error && <p className="text-sm text-down" role="alert">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary">Cancelar</button>
            <button type="submit" disabled={loading} className="btn-primary">{loading ? 'Buscando...' : 'Continuar'}</button>
          </div>
        </form>
      )}

      {step === 2 && leagueToJoin && seasonToJoin && (
        <form onSubmit={handleJoinLeague} className="space-y-4">
          <div className="sub px-4 py-3">
            <p className="eyebrow">Vas a unirte a</p>
            <p className="font-bold text-fg text-lg">{leagueToJoin.name}</p>
            <p className="text-sm text-muted">{seasonToJoin.name}</p>
          </div>

          {unclaimedTeams.length > 0 && (
            <label className={optionClass(joinOption === 'claim')}>
              <input type="radio" name="join-option" value="claim" checked={joinOption === 'claim'} onChange={() => setJoinOption('claim')} className="mt-1 w-4 h-4 accent-[rgb(var(--c-brand))]" />
              <div className="flex-1">
                <span className="font-bold text-fg">Quedarme con un equipo que ya existe</span>
                <p className="text-sm text-muted">Si el admin ya creó tu equipo, recupéralo con su historial.</p>
                {joinOption === 'claim' && (
                  <select value={selectedClaim} onChange={(e) => setSelectedClaim(e.target.value)} className="input mt-3" aria-label="Equipo que quieres reclamar">
                    {unclaimedTeams.map((team) => <option key={team.id} value={team.id}>{team.teamName}</option>)}
                  </select>
                )}
              </div>
            </label>
          )}

          <label className={optionClass(joinOption === 'create')}>
            <input type="radio" name="join-option" value="create" checked={joinOption === 'create'} onChange={() => setJoinOption('create')} className="mt-1 w-4 h-4 accent-[rgb(var(--c-brand))]" />
            <div className="flex-1">
              <span className="font-bold text-fg">Crear un equipo nuevo</span>
              {joinOption === 'create' && (
                <input type="text" value={teamName} onChange={(e) => setTeamName(e.target.value)} className="input mt-3" placeholder="Nombre de tu equipo" aria-label="Nombre de tu equipo" />
              )}
            </div>
          </label>

          {error && <p className="text-sm text-down" role="alert">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setStep(1)} className="btn-secondary">Atrás</button>
            <button type="submit" disabled={loading} className="btn-primary">{loading ? 'Uniéndote...' : 'Unirme'}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}
