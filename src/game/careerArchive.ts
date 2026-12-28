export const CAREER_ARCHIVE_PREFIX = 'agrifarma_career_archive_v1_';
export const CAREER_ARCHIVE_SCHEMA = 'agrifarma.local-career-archive.v1';
export interface CareerArchive {
  schema: typeof CAREER_ARCHIVE_SCHEMA;
  createdAt: string;
  career: unknown;
  designs: unknown;
  ledger: unknown;
}
type ArchiveStorage = Pick<Storage,'length'|'key'|'getItem'|'setItem'>;

export function createCareerArchive(career: unknown, designs: unknown, ledger: unknown, now = new Date()): CareerArchive {
  return { schema:CAREER_ARCHIVE_SCHEMA, createdAt:now.toISOString(), career, designs, ledger };
}
/** Never replace an earlier archive or continue after a failed storage write. */
export function storeCareerArchive(storage: ArchiveStorage, archive: CareerArchive, id: string): string {
  if (!/^[a-zA-Z0-9_-]{8,80}$/.test(id)) throw new Error('Invalid archive ID.');
  const key = CAREER_ARCHIVE_PREFIX + id;
  if (storage.getItem(key) !== null) throw new Error('Archive ID already exists.');
  const data = JSON.stringify(archive);
  if (data.length > 2_000_000) throw new Error('The local archive is too large for browser storage. Download a backup first.');
  storage.setItem(key,data);
  if (storage.getItem(key) !== data) throw new Error('The browser could not verify the saved archive.');
  return key;
}
export function listCareerArchives(storage: ArchiveStorage): Array<{ key: string; createdAt: string }> {
  const entries: Array<{ key: string; createdAt: string }> = [];
  try {
    for (let i=0;i<storage.length;i++) {
      const key=storage.key(i);
      if (!key?.startsWith(CAREER_ARCHIVE_PREFIX)) continue;
      try {
        const value=JSON.parse(storage.getItem(key) ?? 'null');
        if (value?.schema === CAREER_ARCHIVE_SCHEMA && typeof value.createdAt === 'string' &&
            Number.isFinite(Date.parse(value.createdAt))) entries.push({key,createdAt:value.createdAt});
      } catch { /* Ignore damaged archives without deleting them. */ }
    }
  } catch { return []; }
  return entries.sort((a,b) => b.createdAt.localeCompare(a.createdAt));
}
export function readCareerArchive(storage: ArchiveStorage, key: string): CareerArchive {
  if (!key.startsWith(CAREER_ARCHIVE_PREFIX) || !/^[a-zA-Z0-9_-]{8,80}$/.test(key.slice(CAREER_ARCHIVE_PREFIX.length))) {
    throw new Error('Invalid archive key.');
  }
  const value=JSON.parse(storage.getItem(key) ?? 'null') as CareerArchive | null;
  if (!value || value.schema !== CAREER_ARCHIVE_SCHEMA || !value.career || !Array.isArray(value.designs) || !Array.isArray(value.ledger)) {
    throw new Error('The archive is unavailable or damaged.');
  }
  return value;
}
export function downloadCareerArchive(archive: CareerArchive) {
  const blob = new Blob([JSON.stringify(archive,null,2)],{type:'application/json'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href=url; link.download='agrifarma-career-'+archive.createdAt.slice(0,10)+'.json'; link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}
