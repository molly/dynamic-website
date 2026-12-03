import mongoose from 'mongoose';

/**
 * Why the entities sent with a new reading or press entry can't be saved, or null if they can.
 * `about` is kept on the entry's feed entry, so it needs one; other lists (press authors and
 * people) are kept on the entry itself.
 * @param {Object<string, *>} lists Entity ID lists by field name; undefined ones weren't sent
 * @param {boolean} postToFeed Whether a feed entry will be made
 * @returns {?string}
 */
export function newEntryEntitiesError(lists, postToFeed) {
  for (const [name, ids] of Object.entries(lists)) {
    if (
      ids !== undefined &&
      !(Array.isArray(ids) && ids.every((id) => mongoose.isValidObjectId(id)))
    ) {
      return `${name} must be a list of entities.`;
    }
  }
  if (lists.about?.length && !postToFeed) {
    return 'What an entry is about is kept on its feed post: post it to the feed, or leave About empty.';
  }
  return null;
}
