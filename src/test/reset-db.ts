import { db } from '@/storage/db';

export async function resetDb(): Promise<void> {
  await db.open();
  await Promise.all(db.tables.map((table) => table.clear()));
}
