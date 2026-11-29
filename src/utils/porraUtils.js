/**
 * Calcula el ganador de la porra basado en las predicciones y los resultados de la jornada.
 * @param {Object} predictions - Objeto con las predicciones, ej: { userId: { ranking: [uid1, uid2], submittedAt: ... } }
 * @param {Object} results - Objeto de puntuaciones de la jornada, ej: { uid1: 100, uid2: 90 }
 * @param {Object} members - Objeto de miembros de la temporada, para buscar usernames
 * @returns {Object|null} - El objeto del ganador o null si no hay.
 */
export const calculatePorraWinner = (predictions, results, members) => {
    if (!results || Object.keys(results).length === 0 || !predictions || Object.keys(predictions).length === 0) {
        return null; // No hay resultados o predicciones aún
    }

    // Convertir resultados de jornada a un array ordenado por puntos
    const sortedResults = Object.entries(results)
        .filter(([uid, score]) => typeof score === 'number' && members[uid])
        .map(([uid, score]) => ({ uid, score }))
        .sort((a, b) => b.score - a.score);

    // Asignar posición real basada en los resultados ordenados
    const realPositions = {};
    let currentRank = 0;
    let lastScore = -Infinity;
    sortedResults.forEach((player, index) => {
        if (player.score !== lastScore) {
            currentRank = index + 1;
            lastScore = player.score;
        }
        realPositions[player.uid] = currentRank;
    });

    let winner = null;
    let maxScore = -1;

    Object.entries(predictions).forEach(([userId, prediction]) => {
        if (!prediction || !prediction.ranking || !prediction.submittedAt) return; // Saltar si no hay ranking o timestamp

        let score = 0;
        let highestPositionMatched = Infinity; // Para desempate

        prediction.ranking.forEach((predictedUid, index) => {
            const predictedPosition = index + 1;
            const actualPosition = realPositions[predictedUid];
            if (actualPosition === predictedPosition) {
                score++;
                if (actualPosition < highestPositionMatched) {
                    highestPositionMatched = actualPosition;
                }
            }
        });

        // Aplicar reglas
        if (score >= 2) {
            if (score > maxScore) {
                maxScore = score;
                winner = { userId, score, highestPositionMatched, submittedAt: prediction.submittedAt, username: members[userId]?.username || members[userId]?.teamName || 'Desconocido' };
            } else if (score === maxScore) {
                // Desempate por posición más alta
                if (highestPositionMatched < winner.highestPositionMatched) {
                    winner = { userId, score, highestPositionMatched, submittedAt: prediction.submittedAt, username: members[userId]?.username || members[userId]?.teamName || 'Desconocido' };
                } else if (highestPositionMatched === winner.highestPositionMatched) {
                    // Desempate por tiempo de envío
                    if (prediction.submittedAt.toDate() < winner.submittedAt.toDate()) {
                        winner = { userId, score, highestPositionMatched, submittedAt: prediction.submittedAt, username: members[userId]?.username || members[userId]?.teamName || 'Desconocido' };
                    }
                }
            }
        }
    });

    return winner;
};
/** Fecha en el formato de un <input type="datetime-local"> en hora LOCAL (no UTC). */
export const toLocalInputValue = (date) => {
    if (!date) return '';
    const value = typeof date.toDate === 'function' ? date.toDate() : new Date(date);
    if (Number.isNaN(value.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}T${pad(value.getHours())}:${pad(value.getMinutes())}`;
};

const deadlineOf = (porra) => (porra?.deadline?.toDate ? porra.deadline.toDate() : null);

/** ¿Se pueden enviar porras ahora mismo? (abierta y antes del plazo) */
export const isPorraAcceptingPredictions = (porra, now = new Date()) => {
    const deadline = deadlineOf(porra);
    return Boolean(porra?.isOpen && deadline && now < deadline);
};

/**
 * ¿Son ya públicas las porras de todos? Lo son cuando ha pasado el plazo o el
 * admin la ha cerrado. Antes, cada uno solo puede ver la suya (lo exigen las reglas).
 */
export const isPorraRevealed = (porra, now = new Date()) => {
    const deadline = deadlineOf(porra);
    if (!porra || !deadline) return false;
    return porra.isOpen === false || now >= deadline;
};
