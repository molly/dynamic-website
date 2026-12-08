/**
 * Store each post's mentioned entities in its `mentions` field, which entity pages use to list the
 * posts that mention them. Saving a post keeps the field up to date; this fills it in for posts
 * saved before it existed, and puts it right for posts changed straight in the database (by
 * scripts that don't go through the model).
 *
 *   node backend/scripts/syncMentions.js           # dry run: list what would change
 *   node backend/scripts/syncMentions.js --apply   # change it
 *
 * Only `mentions` is written (straight to the database, so saving doesn't resend webmentions).
 * Safe to run again: posts whose mentions are right are left alone.
 */
import mongoose from 'mongoose';
import { postMentionIds } from '../../api/helpers/mentions.js';
import db from '../models/db.js';
import { MICRO_ENTRY_COLLECTION } from '../models/micro/microEntry.schema.js';

const sameIds = (a, b) =>
  a.length === b.length &&
  [...a].map(String).sort().join() === [...b].map(String).sort().join();

async function main() {
  const apply = process.argv.includes('--apply');
  await db.initialize();
  const collection = db.connection.collection(MICRO_ENTRY_COLLECTION);
  const entries = await collection
    .find({}, { projection: { slug: 1, post: 1, updates: 1, mentions: 1 } })
    .toArray();

  let changed = 0;
  for (const entry of entries) {
    const ids = postMentionIds(entry);
    if (sameIds(ids, entry.mentions || [])) {
      continue;
    }
    changed++;
    console.log(
      `${entry.slug || entry._id}: ${ids.length} mention${ids.length === 1 ? '' : 's'}`,
    );
    if (apply) {
      await collection.updateOne(
        { _id: entry._id },
        {
          $set: {
            mentions: ids.map((id) => new mongoose.Types.ObjectId(id)),
          },
        },
      );
    }
  }
  console.log(
    `\n${changed} of ${entries.length} post${entries.length === 1 ? '' : 's'} ${apply ? 'updated' : 'to update (add --apply to save them)'}.`,
  );
  await db.gracefulClose();
}

main().catch(async (err) => {
  console.error(err);
  process.exitCode = 1;
  await db.gracefulClose();
});
