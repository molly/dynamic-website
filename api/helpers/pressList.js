import { DateTime } from 'luxon';
import { listHref, splitChips, tagChips } from './listFilters.js';

// The press page (/press): its filters as links, its tag chips, and its entries by month. Filters
// live in the URL, as they always have: tags (values joined with "-"), search, order ("reverse" for
// oldest first) and page.

// Tags shown as chips before "+ n more tags"
export const VISIBLE_TAGS = 10;

/**
 * The press page with these filters.
 * @param {{tags?: string[], search?: string, order?: string, page?: number}} filters
 * @returns {string}
 */
export const pressHref = ({
  tags = [],
  search = '',
  order = '',
  page = 1,
} = {}) =>
  listHref('/press', {
    tags,
    search,
    order: order === 'reverse' ? 'reverse' : '',
    page,
  });

/**
 * The tag chips: the most used, then the rest behind "+ n more tags". A chosen tag is always
 * shown. Each links to the page with that tag added or, when chosen, taken away.
 * @param {Object[]} allTags Tags used on press, most used first, with frequency.press
 * @param {{tags: string[], search?: string, order?: string}} query
 * @returns {{shown: Object[], more: Object[]}}
 */
export const pressTagChips = (allTags, query) =>
  splitChips(
    tagChips(allTags, query.tags, {
      count: (tag) => tag.frequency?.press,
      href: (tags) => pressHref({ ...query, tags }),
    }),
    VISIBLE_TAGS,
  );

// Entries citing the same story of yours are grouped when each is this close to the last
export const CITING_WINDOW_DAYS = 3;

const dayLabel = (date) =>
  /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? DateTime.fromISO(date).toFormat('LLL d')
    : null;

// "Nov 29–30", "Oct 30–Nov 2", or one day's "Nov 30"
function dayRangeLabel(dates) {
  const days = dates
    .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date))
    .map((date) => DateTime.fromISO(date))
    .sort((a, b) => a - b);
  if (!days.length) {
    return null;
  }
  const first = days[0];
  const last = days.at(-1);
  if (first.hasSame(last, 'day')) {
    return first.toFormat('LLL d');
  }
  return first.hasSame(last, 'month')
    ? `${first.toFormat('LLL d')}–${last.toFormat('d')}`
    : `${first.toFormat('LLL d')}–${last.toFormat('LLL d')}`;
}

/**
 * Entries citing the same story of yours (drewOnLink), each within CITING_WINDOW_DAYS of the last,
 * collected into one item where the first of them falls. A story cited only once stays an entry.
 * @param {Object[]} results In the order shown
 * @returns {Object[]} Entries, and { story, entries } for each group
 */
function groupCitingStories(results) {
  const items = [];
  const open = new Map(); // Story href → its latest group
  for (const article of results) {
    const story = article.drewOnLink;
    const date = DateTime.fromISO(String(article.date || ''));
    const group = story && open.get(story.href);
    if (
      group &&
      date.isValid &&
      group.lastDate.isValid &&
      Math.abs(date.diff(group.lastDate, 'days').days) <= CITING_WINDOW_DAYS
    ) {
      group.entries.push(article);
      group.lastDate = date;
      continue;
    }
    if (story) {
      const created = { story, entries: [article], lastDate: date };
      open.set(story.href, created);
      items.push(created);
    } else {
      items.push(article);
    }
  }
  return items.map((item) => {
    if (!item.entries) {
      return item;
    }
    if (item.entries.length === 1) {
      return item.entries[0];
    }
    const dates = item.entries.map((article) => String(article.date || ''));
    return {
      story: item.story,
      date: dates[0],
      dayLabel: dayRangeLabel(dates),
      entries: item.entries.map((article) => ({
        ...article,
        dayLabel: dayLabel(String(article.date || '')),
      })),
    };
  });
}

/**
 * Press entries under a heading for each month ("November 2026"), or year for those dated only
 * by year, in the order given. Each row gets its day ("Nov 5"), when it has one. Entries citing
 * the same story of yours within a few days are one row, { story, dayLabel, entries }, in the
 * month of the first of them.
 * @param {{date: string, drewOnLink?: {label: string, href: string}}[]} results
 * @returns {{key: string, label: string, rows: Object[]}[]}
 */
export function groupPressByMonth(results) {
  const groups = [];
  for (const item of groupCitingStories(results)) {
    const date = String(item.date || '');
    const key = date.slice(0, date.length >= 7 ? 7 : 4);
    let group = groups.at(-1);
    if (!group || group.key !== key) {
      group = {
        key,
        label:
          key.length === 7
            ? DateTime.fromISO(key).toFormat('LLLL yyyy')
            : key || 'Undated',
        rows: [],
      };
      groups.push(group);
    }
    group.rows.push(item.story ? item : { ...item, dayLabel: dayLabel(date) });
  }
  return groups;
}
