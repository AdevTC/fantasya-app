import React, { useState, useEffect } from 'react';
import { collection, serverTimestamp, doc, getDoc, writeBatch } from 'firebase/firestore';
import { db, auth } from '../config/firebase';
import toast from 'react-hot-toast';
import Modal from './Modal';
import { Trophy } from './icons';

// Código de 6 caracteres sin letras/números confundibles (0/O, 1/I/L).
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function generateInviteCode(length = 6) {
  const values = new Uint32Array(length);
  crypto.getRandomValues(values);
  return Array.from(values, (v) => CODE_ALPHABET[v % CODE_ALPHABET.length]).join('');
}

export default function CreateLeagueModal({ isOpen, onClose, onLeagueCreated }) {
  const [leagueName, setLeagueName] = useState('');
  const [teamName, setTeamName] = useState('');
  const [loading, setLoading] = useState(false);

  const handleCreateLeague = async (e) => {
    e.preventDefault();
    if (!leagueName.trim() || !teamName.trim()) {
      toast.error('Debes rellenar el nombre de la liga y de tu equipo.');
      return;
    }
    if (teamName.length > 24) {
      toast.error('El nombre del equipo no puede tener más de 24 caracteres.');
      return;
    }
    setLoading(true);

    try {
      const user = auth.currentUser;
      if (!user) throw new Error("Usuario no autenticado");

      const userProfileRef = doc(db, 'users', user.uid);
      const userProfileSnap = await getDoc(userProfileRef);
      if (!userProfileSnap.exists()) throw new Error("No se encontró el perfil del usuario.");

      const userData = userProfileSnap.data();
      const username = userData.username;
      const userPhotoURL = userData.photoURL || '';

      const newLeagueRef = doc(collection(db, 'leagues'));
      const batch = writeBatch(db);

      const initialSeasonId = 'season_1';

      batch.set(newLeagueRef, {
        name: leagueName.trim(),
        createdAt: serverTimestamp(),
        ownerId: user.uid,
        activeSeason: initialSeasonId,
      });

      const seasonRef = doc(db, 'leagues', newLeagueRef.id, 'seasons', initialSeasonId);
      batch.set(seasonRef, {
        name: 'Temporada 1',
        seasonNumber: 1,
        createdAt: serverTimestamp(),
        members: {
          [user.uid]: {
            username: username,
            teamName: teamName.trim(),
            photoURL: userPhotoURL,
            role: 'admin',
            totalPoints: 0,
            finances: { budget: 200, teamValue: 0 }
          }
        },
        inviteCode: generateInviteCode()
      });

      await batch.commit();

      toast.success('Liga creada');
      onLeagueCreated?.({ leagueId: newLeagueRef.id, seasonId: initialSeasonId });
      onClose();

    } catch (err) {
      console.error("Error al crear la liga:", err);
      toast.error("No se pudo crear la liga. Inténtalo de nuevo.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { if (!isOpen) { setLeagueName(''); setTeamName(''); } }, [isOpen]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Crear liga" icon={<Trophy size={20} />} size="md">
      <form onSubmit={handleCreateLeague} className="space-y-4">
        <div>
          <label className="label" htmlFor="league-name">Nombre de la liga</label>
          <input id="league-name" type="text" autoFocus maxLength={60} value={leagueName} onChange={(e) => setLeagueName(e.target.value)} className="input" placeholder="Ej.: Liga de los lunes" />
        </div>
        <div>
          <label className="label" htmlFor="team-name">Nombre de tu equipo</label>
          <input id="team-name" type="text" maxLength={24} value={teamName} onChange={(e) => setTeamName(e.target.value)} className="input" placeholder="Ej.: Los Máquinas FC" />
          <p className="text-xs text-muted mt-2">Máximo 24 caracteres. Podrás cambiarlo después.</p>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary">Cancelar</button>
          <button type="submit" disabled={loading} className="btn-primary">{loading ? 'Creando...' : 'Crear liga'}</button>
        </div>
      </form>
    </Modal>
  );
}
