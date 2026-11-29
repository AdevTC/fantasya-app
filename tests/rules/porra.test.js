import test, { after, before, beforeEach } from 'node:test';
import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import {
  Timestamp,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { createRulesEnvironment, IDS, seedLeagueFixture } from './test-env.js';

let env;
const HOUR = 60 * 60 * 1000;

const porraPath = (porraId) => ['leagues', IDS.league, 'seasons', IDS.season, 'porra', porraId];
const prediction = (ranking) => ({ ranking, submittedAt: Timestamp.now(), username: 'x' });

before(async () => {
  env = await createRulesEnvironment();
});

beforeEach(async () => {
  await env.clearFirestore();
  await seedLeagueFixture(env);
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    const porras = {
      // Abierta y con plazo por delante.
      round_open: { isOpen: true, deadline: Timestamp.fromMillis(Date.now() + 24 * HOUR), submitted: [IDS.admin] },
      // Abierta pero con el plazo ya vencido.
      round_past: { isOpen: true, deadline: Timestamp.fromMillis(Date.now() - HOUR) },
      // Cerrada a mano antes del plazo.
      round_closed: { isOpen: false, deadline: Timestamp.fromMillis(Date.now() + 24 * HOUR) },
    };
    for (const [porraId, data] of Object.entries(porras)) {
      await setDoc(doc(db, ...porraPath(porraId)), data);
      await setDoc(doc(db, ...porraPath(porraId), 'predictions', IDS.admin), prediction([IDS.admin, IDS.member]));
      await setDoc(doc(db, ...porraPath(porraId), 'predictions', IDS.member), prediction([IDS.member, IDS.admin]));
    }
  });
});

after(async () => env.cleanup());

test('antes del plazo un miembro solo puede leer su propia porra', async () => {
  const db = env.authenticatedContext(IDS.member).firestore();
  await assertSucceeds(getDoc(doc(db, ...porraPath('round_open'), 'predictions', IDS.member)));
  await assertFails(getDoc(doc(db, ...porraPath('round_open'), 'predictions', IDS.admin)));
  await assertFails(getDocs(collection(db, ...porraPath('round_open'), 'predictions')));
});

test('el admin de la liga puede ver todas las porras en cualquier momento', async () => {
  const db = env.authenticatedContext(IDS.admin).firestore();
  await assertSucceeds(getDocs(collection(db, ...porraPath('round_open'), 'predictions')));
});

test('tras el plazo o al cerrarla, las porras son públicas', async () => {
  const member = env.authenticatedContext(IDS.member).firestore();
  const outsider = env.authenticatedContext(IDS.outsider).firestore();
  await assertSucceeds(getDocs(collection(member, ...porraPath('round_past'), 'predictions')));
  await assertSucceeds(getDoc(doc(member, ...porraPath('round_closed'), 'predictions', IDS.admin)));
  await assertSucceeds(getDocs(collection(outsider, ...porraPath('round_closed'), 'predictions')));
});

test('un miembro solo envía su porra mientras está abierta y en plazo', async () => {
  const db = env.authenticatedContext(IDS.member).firestore();
  await assertSucceeds(setDoc(doc(db, ...porraPath('round_open'), 'predictions', IDS.member), prediction([IDS.admin, IDS.member])));
  await assertFails(setDoc(doc(db, ...porraPath('round_past'), 'predictions', IDS.member), prediction([IDS.admin, IDS.member])));
  await assertFails(setDoc(doc(db, ...porraPath('round_closed'), 'predictions', IDS.member), prediction([IDS.admin, IDS.member])));
  await assertFails(setDoc(doc(db, ...porraPath('round_open'), 'predictions', IDS.admin), prediction([IDS.member, IDS.admin])));
});

test('quien no juega en la liga no puede enviar porras', async () => {
  const db = env.authenticatedContext(IDS.outsider).firestore();
  await assertFails(setDoc(doc(db, ...porraPath('round_open'), 'predictions', IDS.outsider), prediction([IDS.admin])));
});

test('el admin puede rellenar la porra de otro equipo aunque haya vencido el plazo', async () => {
  const db = env.authenticatedContext(IDS.admin).firestore();
  await assertSucceeds(setDoc(doc(db, ...porraPath('round_past'), 'predictions', IDS.placeholder), prediction([IDS.member])));
});

test('un miembro solo puede añadirse a sí mismo en la lista de envíos', async () => {
  const db = env.authenticatedContext(IDS.member).firestore();
  const porraRef = doc(db, ...porraPath('round_open'));
  await assertSucceeds(updateDoc(porraRef, { submitted: arrayUnion(IDS.member) }));
  await assertFails(updateDoc(porraRef, { submitted: arrayUnion(IDS.placeholder) }));
  await assertFails(updateDoc(porraRef, { isOpen: false }));
  await assertFails(updateDoc(porraRef, { deadline: Timestamp.fromMillis(Date.now() + 99 * HOUR) }));
});

test('quien no juega en la liga no puede tocar la lista de envíos', async () => {
  const db = env.authenticatedContext(IDS.outsider).firestore();
  await assertFails(updateDoc(doc(db, ...porraPath('round_open')), { submitted: arrayUnion(IDS.outsider) }));
});
