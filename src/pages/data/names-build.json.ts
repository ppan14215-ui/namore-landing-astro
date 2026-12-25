/**
 * What this build was made from. functions/api/names-status.js compares `rows`
 * with the live database, and scripts/name-watch.mjs waits for `stamp` to see
 * that a rebuild it asked for is online. scripts/pack-names.mjs adds the file
 * counts after the build.
 */
import { getAllNames, catalogRowCount } from '@/lib/names';
import stamp from '@/data/names-stamp.json';

declare const process: { env: { CF_PAGES_COMMIT_SHA?: string } };

export async function GET() {
  const all = await getAllNames();
  return new Response(
    JSON.stringify({
      rows: catalogRowCount,
      pages: all.length,
      stamp: stamp.at,
      commit: process.env.CF_PAGES_COMMIT_SHA ?? null,
      builtAt: new Date().toISOString(),
    }),
    { headers: { 'content-type': 'application/json; charset=utf-8' } },
  );
}
