import { notFound } from "next/navigation";

// Every API record id is a UUID (Prisma @default(uuid(7))).
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A malformed id in the URL (/students/not-a-uuid) can never load: the API answers 400 and the page
 * offered a "Try again" that always fails. Show the not-found page instead (audit W15).
 */
export function requireRecordId(id: string): string {
  if (!UUID.test(id)) notFound();
  return id;
}
