import { collection, documentId, getDocs, query, where } from 'firebase/firestore';
import { db } from '../config/firebase';

// Firestore admite como máximo 30 valores en un filtro `in`.
const IN_LIMIT = 30;

/**
 * Perfiles públicos de varios usuarios por uid, en lotes de 30.
 * Devuelve un objeto { uid: perfil }. Los uid vacíos o repetidos se ignoran.
 */
export async function fetchUsersByIds(ids) {
    const unique = [...new Set((ids || []).filter((id) => typeof id === 'string' && id.length > 0))];
    if (unique.length === 0) return {};

    const chunks = [];
    for (let i = 0; i < unique.length; i += IN_LIMIT) chunks.push(unique.slice(i, i + IN_LIMIT));

    const snapshots = await Promise.all(chunks.map((chunk) =>
        getDocs(query(collection(db, 'users'), where(documentId(), 'in', chunk)))));

    const profiles = {};
    snapshots.forEach((snapshot) => {
        snapshot.forEach((doc) => {
            profiles[doc.id] = doc.data();
        });
    });
    return profiles;
}
