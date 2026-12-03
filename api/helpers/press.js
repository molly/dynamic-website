import { DateTime } from 'luxon';

// How a press entry reads in the feed. The metadata column's verb comes from the medium ("In the
// press", "Published", "Spoke", "Appeared on"); your part in a piece goes in the sentence about
// it ("Quoted in The Atlantic").

const ROLE_PHRASES = {
  quoted: 'Quoted in',
  cited: 'Cited in',
  interviewed: 'Interviewed in',
  profiled: 'Profiled in',
  'panel member': 'On a panel in',
};

const KIND_DETAILS = {
  article: { icon: 'newspaper', verb: 'In the press' },
  freelance: { icon: 'newspaper', verb: 'Published' },
  podcast: { icon: 'speaker', verb: 'Appeared on' },
  radio: { icon: 'speaker', verb: 'Appeared on' },
  video: { icon: 'tv', verb: 'Appeared in' },
  tv: { icon: 'tv', verb: 'Appeared on' },
  talk: { icon: 'chat', verb: 'Spoke' },
};

// How the press page shows each medium: a word and its icon (pug/mixins/feed/icon.pug). Articles,
// most of the list, go unlabeled.
const PAGE_KINDS = {
  freelance: { label: 'freelance', icon: 'pencil' },
  podcast: { label: 'podcast', icon: 'microphone' },
  radio: { label: 'radio', icon: 'speaker' },
  video: { label: 'video', icon: 'video' },
  tv: { label: 'TV', icon: 'tv' },
  talk: { label: 'talk', icon: 'chat' },
};

/**
 * A press entry's medium as the press page shows it, or null for an article (also what one
 * without a kind is).
 * @param {{kind?: string}} press
 * @returns {?{label: string, icon: string}}
 */
export const pressPageKind = (press) => PAGE_KINDS[press?.kind] || null;

/**
 * When a press piece goes in the feed: on the day it was published (midnight Eastern), so the feed
 * lists press by publication rather than by when it was added. Null, for the time it's added,
 * when the date has no day ("2025-03") or is after today (an upcoming talk shows when it's
 * announced).
 * @param {{date?: string}} press
 * @returns {?Date}
 */
export function pressFeedDate(press, { now = DateTime.now() } = {}) {
  const date = String(press?.date || '');
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    date > now.setZone('America/New_York').toISODate()
  ) {
    return null;
  }
  return DateTime.fromISO(date, { zone: 'America/New_York' }).toJSDate();
}

/**
 * Whether a talk hasn't happened yet: its date is after today (Eastern).
 * @param {{kind?: string, date?: string}} press
 */
export function isUpcoming(press, { now = DateTime.now() } = {}) {
  if (
    press.kind !== 'talk' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(String(press.date || ''))
  ) {
    return false;
  }
  return press.date > now.setZone('America/New_York').toISODate();
}

/**
 * Icon, verb and the phrase for your role, for a press entry.
 * @param {{kind?: string, role?: string, date?: string}} press
 * @returns {{icon: string, verb: string, rolePhrase: ?string}}
 */
export function getPressDetails(press, { now } = {}) {
  const details = KIND_DETAILS[press.kind] || KIND_DETAILS.article;
  return {
    icon: details.icon,
    verb: isUpcoming(press, { now }) ? 'Speaking' : details.verb,
    rolePhrase: ROLE_PHRASES[press.role] || null,
  };
}
