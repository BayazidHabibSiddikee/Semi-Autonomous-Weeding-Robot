import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { CropFieldId } from '../game/types';
import { FieldNotesMap } from '../components/FieldMissionQueuePanel';

export const FIELD_NOTE_MAX_LENGTH = 240;
const SAFE_ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
const MAX_FIELD_ORDER_SIZE = 12;
const QUEUE_PREF_DOC_ID = 'queue_order';

function formatTimestamp(ts: unknown): string {
  if (ts instanceof Timestamp) {
    return ts.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function sanitizeFieldNoteText(raw: string): string {
  return raw.trim().slice(0, FIELD_NOTE_MAX_LENGTH);
}

export function subscribeFieldNotes(
  userId: string,
  onUpdate: (notes: FieldNotesMap, existingFieldIds: Set<CropFieldId>) => void,
  onFailure?: (err: Error) => void
): () => void {
  const collectionPath = `users/${userId}/fieldNotes`;
  const notesQuery = query(
    collection(db, collectionPath),
    where('ownerId', '==', userId)
  );

  return onSnapshot(
    notesQuery,
    (snapshot) => {
      const next: FieldNotesMap = {};
      const existingIds = new Set<CropFieldId>();
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        const fId = docSnap.id as CropFieldId;
        if (typeof data.text === 'string' && data.text.trim()) {
          next[fId] = {
            text: data.text,
            updatedAt: formatTimestamp(data.updatedAt),
          };
          existingIds.add(fId);
        }
      });
      onUpdate(next, existingIds);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, collectionPath);
      } catch (wrapped) {
        onFailure?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function saveFieldNoteCloud(
  userId: string,
  fieldId: CropFieldId,
  rawText: string,
  existsInCloud: boolean
): Promise<void> {
  const text = sanitizeFieldNoteText(rawText);
  if (!text) return;
  if (!SAFE_ID_PATTERN.test(userId) || !SAFE_ID_PATTERN.test(fieldId) || fieldId.length > 64) {
    throw new Error('Invalid user or field identifier.');
  }

  const docPath = `users/${userId}/fieldNotes/${fieldId}`;
  const ref = doc(db, 'users', userId, 'fieldNotes', fieldId);

  try {
    if (existsInCloud) {
      await updateDoc(ref, {
        text,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: userId,
        fieldId,
        text,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existsInCloud ? OperationType.UPDATE : OperationType.CREATE,
      docPath
    );
  }
}

export async function deleteFieldNoteCloud(
  userId: string,
  fieldId: CropFieldId
): Promise<void> {
  if (!SAFE_ID_PATTERN.test(userId) || !SAFE_ID_PATTERN.test(fieldId)) return;
  const docPath = `users/${userId}/fieldNotes/${fieldId}`;
  const ref = doc(db, 'users', userId, 'fieldNotes', fieldId);

  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function loadMissionQueueOrderCloud(
  userId: string
): Promise<{ fieldOrder: CropFieldId[]; exists: boolean }> {
  if (!SAFE_ID_PATTERN.test(userId)) return { fieldOrder: [], exists: false };
  const docPath = `users/${userId}/missionPrefs/${QUEUE_PREF_DOC_ID}`;
  const ref = doc(db, 'users', userId, 'missionPrefs', QUEUE_PREF_DOC_ID);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return { fieldOrder: [], exists: false };
    const data = snap.data();
    const list = Array.isArray(data.fieldOrder)
      ? data.fieldOrder.filter(
          (id): id is CropFieldId =>
            typeof id === 'string' && SAFE_ID_PATTERN.test(id) && id.length <= 64
        )
      : [];
    return { fieldOrder: list.slice(0, MAX_FIELD_ORDER_SIZE), exists: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function saveMissionQueueOrderCloud(
  userId: string,
  fieldOrder: CropFieldId[],
  existsInCloud: boolean
): Promise<void> {
  if (!SAFE_ID_PATTERN.test(userId)) return;
  const sanitized = fieldOrder
    .filter((id) => typeof id === 'string' && SAFE_ID_PATTERN.test(id) && id.length <= 64)
    .slice(0, MAX_FIELD_ORDER_SIZE);
  if (sanitized.length === 0) return;

  const docPath = `users/${userId}/missionPrefs/${QUEUE_PREF_DOC_ID}`;
  const ref = doc(db, 'users', userId, 'missionPrefs', QUEUE_PREF_DOC_ID);

  try {
    if (existsInCloud) {
      await updateDoc(ref, {
        fieldOrder: sanitized,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: userId,
        fieldOrder: sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existsInCloud ? OperationType.UPDATE : OperationType.CREATE,
      docPath
    );
  }
}
