// Which feed entries belong to an entity: its page lists those marked as about it, those with its
// tag, press it was in (a talk's fellow panelist, a podcast's guest: PressEntry.people), and posts
// that mention it (MicroEntry.mentions). Used by entity pages (entityPage.js) and kept free of
// imports, so anything can use it.

const idOf = (value) => String(value?._id ?? value);

/**
 * The feed entries an entity's page lists: those marked as about it, those with its tag (so
 * posts tagged before entities existed show up without being marked again), the feed entries
 * of press it was in, and those of posts that mention it.
 * @param {{_id: *, tag?: *}} entity
 * @param {{pressIds?: *[], microIds?: *[]}} [options] pressIds: press entries listing the entity
 *   among their people. microIds: posts that mention it
 */
export function entityEntriesQuery(
  entity,
  { pressIds = [], microIds = [] } = {},
) {
  return {
    deletedAt: null,
    $or: [
      { about: entity._id },
      ...(entity.tag ? [{ tags: entity.tag }] : []),
      ...(pressIds.length ? [{ press: { $in: pressIds } }] : []),
      ...(microIds.length ? [{ micro: { $in: microIds } }] : []),
    ],
  };
}

/**
 * Whether an entry is on the entity's page only because its post mentions the entity: it isn't
 * marked as about it, doesn't have its tag, and isn't press it was in.
 * @param {{about?: *[], tags?: *[], press?: *}} entry
 * @param {{_id: *, tag?: *}} entity
 * @param {*[]} [pressIds] Press entries listing the entity among their people
 */
export function onlyMentions(entry, entity, pressIds = []) {
  const id = idOf(entity);
  return !(
    (entry.about || []).some((about) => idOf(about) === id) ||
    (entity.tag &&
      (entry.tags || []).some((tag) => idOf(tag) === idOf(entity.tag))) ||
    (entry.press &&
      pressIds.some((pressId) => idOf(pressId) === idOf(entry.press)))
  );
}

/**
 * How many entries each entity has, counting an entry once even when it's about the entity, has
 * its tag, has it among its press's people and mentions it.
 * @param {{_id: *, tag?: *}[]} entities
 * @param {{about?: *[], tags?: *[], people?: *[], mentions?: *[]}[]} entries people: its press's
 *   people. mentions: the entities its post mentions
 * @returns {Map<string, number>} By entity id
 */
export function countEntityEntries(entities, entries) {
  const byTag = new Map();
  for (const entity of entities) {
    if (entity.tag) {
      byTag.set(idOf(entity.tag), [
        ...(byTag.get(idOf(entity.tag)) || []),
        idOf(entity),
      ]);
    }
  }
  const counts = new Map();
  for (const entry of entries) {
    const ids = new Set([
      ...(entry.about || []).map(idOf),
      ...(entry.tags || []).flatMap((tag) => byTag.get(idOf(tag)) || []),
      ...(entry.people || []).map(idOf),
      ...(entry.mentions || []).map(idOf),
    ]);
    for (const id of ids) {
      counts.set(id, (counts.get(id) || 0) + 1);
    }
  }
  return counts;
}
