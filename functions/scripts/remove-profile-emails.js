// Quita el campo `email` de los perfiles (`users/{uid}`).
//
// Los perfiles los puede leer cualquier usuario con sesión, así que el email no
// debe estar ahí (ya vive en Firebase Auth). Los perfiles nuevos ya no lo
// guardan; este script limpia los antiguos.
//
// Uso (desde functions/, con credenciales de administrador del proyecto):
//   node scripts/remove-profile-emails.js --project <id>            → solo cuenta
//   node scripts/remove-profile-emails.js --project <id> --apply    → borra el campo
const { initializeApp } = require('firebase-admin/app');
const { FieldValue, getFirestore } = require('firebase-admin/firestore');

function readArgs(argv) {
  const projectIndex = argv.indexOf('--project');
  return {
    projectId: projectIndex >= 0 ? argv[projectIndex + 1] : null,
    apply: argv.includes('--apply'),
  };
}

async function main() {
  const { projectId, apply } = readArgs(process.argv.slice(2));
  if (!projectId) {
    console.error('Indica el proyecto: --project <id>');
    process.exitCode = 1;
    return;
  }

  initializeApp({ projectId });
  const db = getFirestore();
  const snapshot = await db.collection('users').get();
  const withEmail = snapshot.docs.filter((doc) => doc.get('email') !== undefined);
  console.log(`Proyecto ${projectId}: ${withEmail.length} de ${snapshot.size} perfiles tienen email.`);

  if (!apply) {
    console.log('Nada cambiado. Añade --apply para borrar el campo.');
    return;
  }

  for (let i = 0; i < withEmail.length; i += 400) {
    const batch = db.batch();
    withEmail.slice(i, i + 400).forEach((doc) => batch.update(doc.ref, { email: FieldValue.delete() }));
    await batch.commit();
  }
  console.log(`Campo email borrado de ${withEmail.length} perfiles.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
