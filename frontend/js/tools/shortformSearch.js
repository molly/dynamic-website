import axios from 'axios';
import debounce from 'lodash.debounce';
import { escapeHtml } from '../helpers/escapeHtml.js';

// A search box for shortform reading entries, used by the article card and roundup blocks. The
// article card also finds your own posts: micro posts, newsletter issues and press.

/**
 * What a block keeps of an entry, so threads and fallbacks don't need to look it up again.
 * @param {Object} entry
 */
export function snapshotOf(entry) {
  return {
    title: entry.title,
    href: entry.href,
    work: entry.work,
    author: entry.author,
  };
}

// How each kind of your own post is named in the results.
const OWN_KINDS = {
  FeedEntryMicro: 'your post',
  FeedEntryCitationNeeded: 'Citation Needed',
  FeedEntryPress: 'press',
};

const searchReading = (q) =>
  axios
    .get('/dynamic-api/shortform/search', { params: { q } })
    .then(({ data }) =>
      data.map((entry) => ({
        entry,
        own: false,
        title: entry.title,
        meta: [entry.work, entry.author].filter(Boolean).join(' · '),
      })),
    );

// The server returns each post with `snapshot`, what the card stores.
const searchOwnPosts = (q) =>
  axios
    .get('/dynamic-api/feed/entries/search', {
      params: { q, kinds: 'micro,citationNeeded,press' },
    })
    .then(({ data }) =>
      data
        .filter((entry) => entry.snapshot)
        .map((entry) => ({
          entry,
          own: true,
          title: entry.label,
          meta: [
            OWN_KINDS[entry.type],
            String(entry.createdAt || '').slice(0, 10),
          ]
            .filter(Boolean)
            .join(' · '),
        })),
    );

/**
 * Render a search box into a container; calls onPick(entry, { own }) with the chosen entry: a
 * reading entry, or with own: true one of your posts as the feed entry search gives it.
 * @param {HTMLElement} container
 * @param {(entry: Object, picked: {own: boolean}) => void} onPick
 * @param {{ownPosts?: boolean}} [options] ownPosts: search your own posts too
 */
export function createShortformSearch(
  container,
  onPick,
  { ownPosts = false } = {},
) {
  const what = ownPosts ? 'your reading list and posts' : 'your reading list';
  container.innerHTML = `
    <input type="text" class="shortform-search" placeholder="Search ${what} by title${ownPosts ? ', text' : ''}, outlet or author" aria-label="Search ${what}">
    <ul class="shortform-results"></ul>`;
  const input = container.querySelector('input');
  const list = container.querySelector('ul');
  let results = [];
  let sequence = 0;

  const search = async () => {
    const mine = ++sequence;
    const found = await Promise.all([
      searchReading(input.value),
      ownPosts ? searchOwnPosts(input.value) : [],
    ]);
    if (mine !== sequence) {
      return;
    }
    results = found.flat();
    list.innerHTML = results.length
      ? results
          .map(
            (result, i) =>
              `<li><button type="button" data-result="${i}">${escapeHtml(result.title)} <span class="picker-meta">${escapeHtml(result.meta)}</span></button></li>`,
          )
          .join('')
      : '<li class="side-hint">Nothing found.</li>';
  };

  // Typing here shouldn't trigger the editor's keyboard handling.
  container.addEventListener('keydown', (evt) => {
    evt.stopPropagation();
    if (evt.key === 'Enter') {
      evt.preventDefault();
      list.querySelector('button')?.click();
    }
  });
  input.addEventListener(
    'input',
    debounce(() => search().catch(console.error), 200),
  );
  list.addEventListener('click', (evt) => {
    const result = results[evt.target.closest('button')?.dataset.result];
    if (result) {
      onPick(result.entry, { own: result.own });
    }
  });
  search().catch(console.error);
  return input;
}
