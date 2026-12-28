import { reauthenticateWithPopup } from 'firebase/auth';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, auth, googleProvider } from '../lib/firebaseApp';
import { ensureAppCheck } from './careerEconomyApi';

// Keep this list in sync with functions/privacyExport.cjs.
const collections = [
  'account', 'careerProfiles', 'botDesigns', 'coinLedger', 'fieldSessions', 'fieldSessionState',
  'fieldNotes', 'missionPrefs', 'roverOrders',
] as const;
type ExportPage = { documents: Array<{ id: string; data: unknown }>; nextCursor: string | null };

export async function downloadPlayerData(): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in to export your cloud data.');
  await reauthenticateWithPopup(user, googleProvider);
  await ensureAppCheck();
  const call = httpsCallable<{ collection: string; cursor: string | null }, ExportPage>(
    getFunctions(app, 'us-central1'), 'exportPlayerData',
  );
  const data: Record<string, ExportPage['documents']> = {};
  for (const collection of collections) {
    const documents: ExportPage['documents'] = [];
    const seen = new Set<string>();
    let cursor: string | null = null;
    do {
      if (auth.currentUser?.uid !== user.uid) throw new Error('The signed-in account changed. Start the export again.');
      const page: ExportPage = (await call({ collection, cursor })).data;
      documents.push(...page.documents);
      cursor = page.nextCursor;
      if (cursor && seen.has(cursor)) throw new Error('The export could not advance. Try again.');
      if (cursor) seen.add(cursor);
    } while (cursor);
    data[collection] = documents;
  }
  const account = {
    uid: user.uid, email: user.email, emailVerified: user.emailVerified, displayName: user.displayName,
    createdAt: user.metadata.creationTime, lastSignIn: user.metadata.lastSignInTime,
    providers: user.providerData.map(provider => provider.providerId),
  };
  const file = new Blob([JSON.stringify({ formatVersion: 1, exportedAt: new Date().toISOString(), account, collections: data }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'agrifarma-cloud-data.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
