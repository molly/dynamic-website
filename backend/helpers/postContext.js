import { ArchivedLink } from '../models/archivedLink.model.js';
import { Entity } from '../models/entity.model.js';
import { PressEntry, ShortformEntry } from '../models/entry.model.js';
import { FeedEntry } from '../models/feed/feedEntry.model.js';
import MicroEntry from '../models/micro/microEntry.model.js';
import { feedEntryHref, labelFeedEntry, microText } from './feedEntries.js';
import { extractUrlsFromBlocks } from './links.js';
import { expandMentionsInPost, loadMentionedEntities } from './mentions.js';

// What a post needs looked up before it can be shown: mentioned entities, the reading entries
// that article cards and roundups point at, your own posts that article cards point at, and
// Wayback copies of the links it shows.

// The fields the article card and roundup blocks show.
export const SHORTFORM_CARD_FIELDS =
  'title subtitle author work publisher href date excerpts completed started entryAdded paywalled giftLink outlet';

// The outlet fields a card needs: whether its articles are paywalled unless marked otherwise.
export const OUTLET_CARD_POPULATE = {
  path: 'outlet',
  model: Entity,
  select: 'name paywalledByDefault',
};

// A micro post's related posts, with what their cards need.
export const RELATED_POPULATE = {
  path: 'relatedPosts.ref',
  populate: OUTLET_CARD_POPULATE,
};

// A post's blocks, with the blocks inside comparisons.
const withNestedBlocks = (blocks = []) =>
  blocks.flatMap((block) =>
    block.type === 'comparison'
      ? [
          block,
          ...[block.data?.left?.block, block.data?.right?.block].filter(
            Boolean,
          ),
        ]
      : [block],
  );

// An article card points at a reading entry, or with model 'FeedEntry' at one of your own posts
// (a micro post, newsletter issue or press piece).
const OWN_POST = 'FeedEntry';
const isOwnPostCard = (block) => block.data?.model === OWN_POST;

function referencedShortformIds(posts) {
  const ids = new Set();
  for (const post of posts) {
    for (const block of withNestedBlocks(post?.blocks)) {
      if (
        block.type === 'article' &&
        block.data?.ref &&
        !isOwnPostCard(block)
      ) {
        ids.add(String(block.data.ref));
      } else if (block.type === 'roundup') {
        for (const item of block.data?.items || []) {
          if (item.ref) {
            ids.add(String(item.ref));
          }
        }
      }
    }
  }
  return [...ids];
}

async function loadReferencedShortform(posts) {
  const ids = referencedShortformIds(posts);
  if (!ids.length) {
    return {};
  }
  const entries = await ShortformEntry.find(
    { _id: { $in: ids } },
    SHORTFORM_CARD_FIELDS,
  )
    .populate(OUTLET_CARD_POPULATE)
    .lean();
  return Object.fromEntries(entries.map((e) => [String(e._id), e]));
}

// What an own-post card needs of each kind of feed entry.
export const OWN_POST_POPULATE = [
  { path: 'micro', model: MicroEntry, select: 'title slug post' },
  { path: 'press', model: PressEntry, select: 'title href work leadImage' },
];

const DEK_LENGTH = 200;
const shorten = (text, length) =>
  text.length > length ? `${text.slice(0, length - 1).trimEnd()}…` : text;

const stripTags = (html) =>
  String(html || '')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .trim();

// A post's first picture, from an image or gallery block.
function firstImage(blocks = []) {
  for (const block of blocks) {
    if (block.type === 'image' && block.data?.file?.url) {
      return { image: block.data.file.url, imageAlt: block.data.alt || '' };
    }
    const file = block.type === 'gallery' && block.data?.files?.[0];
    if (file?.url) {
      return { image: file.url, imageAlt: file.alt || '' };
    }
  }
  return { image: null, imageAlt: '' };
}

/**
 * An article card's entry for one of your own posts (a micro post, a newsletter issue or a press
 * piece, populated with OWN_POST_POPULATE), shown like the "Followed up in" cards: a picture, the
 * title, and a line under it (`dek`). A newsletter issue's line is its excerpt; a titled micro
 * post's is the start of its text (an untitled one is named by that already); a press piece's is
 * its outlet.
 * @param {Object} entry A feed entry
 * @param {{site?: string}} [options] site: prefix for links within the site, for a link that has
 *   to work elsewhere (the snapshot the editor stores, which threads and webmentions use)
 * @returns {?Object}
 */
export function ownPostCard(entry, { site = '' } = {}) {
  const href = feedEntryHref(entry);
  if (!href) {
    return null;
  }
  const card = {
    title: labelFeedEntry(entry).label,
    href: href.startsWith('/') ? `${site}${href}` : href,
  };
  if (entry.press) {
    return {
      ...card,
      title: entry.press.title,
      image: entry.press.leadImage || null,
      imageAlt: '',
      dek: entry.press.work || '',
    };
  }
  if (entry.micro) {
    return {
      ...card,
      ...firstImage(entry.micro.post?.blocks),
      dek: entry.micro.title ? shorten(microText(entry.micro), DEK_LENGTH) : '',
    };
  }
  return {
    ...card,
    image: entry.image || null,
    imageAlt: entry.imageAlt || '',
    dek: stripTags(entry.excerpt),
  };
}

function referencedOwnPostIds(posts) {
  const ids = new Set();
  for (const post of posts) {
    for (const block of withNestedBlocks(post?.blocks)) {
      if (block.type === 'article' && block.data?.ref && isOwnPostCard(block)) {
        ids.add(String(block.data.ref));
      }
    }
  }
  return [...ids];
}

async function loadReferencedOwnPosts(posts) {
  const ids = referencedOwnPostIds(posts);
  if (!ids.length) {
    return {};
  }
  const entries = await FeedEntry.find({ _id: { $in: ids }, deletedAt: null })
    .populate(OWN_POST_POPULATE)
    .lean();
  return Object.fromEntries(
    entries
      // A micro post's feed entry outlives the post when it's deleted
      .filter((entry) => entry.__t !== 'FeedEntryMicro' || entry.micro)
      .map((entry) => [String(entry._id), ownPostCard(entry)])
      .filter(([, card]) => card),
  );
}

/**
 * The reading entry or own post an article card points at, as it is now, from loadPostContext.
 * Undefined when it's gone; the card's stored snapshot stands in for it then.
 * @param {Object} data The block's data
 * @param {{shortform?: Object, ownPosts?: Object}} context
 * @returns {Object|undefined}
 */
export const currentArticleEntry = (
  data,
  { shortform = {}, ownPosts = {} } = {},
) => (data?.model === OWN_POST ? ownPosts : shortform)[String(data?.ref)];

/**
 * Wayback copies of these URLs, as { url: archiveUrl }, for the ones archived successfully.
 * @param {string[]} urls
 */
export async function loadArchives(urls) {
  const unique = [...new Set(urls.filter(Boolean))];
  if (!unique.length) {
    return {};
  }
  const records = await ArchivedLink.find(
    { url: { $in: unique }, status: 'ok' },
    'url archiveUrl',
  ).lean();
  return Object.fromEntries(records.map((r) => [r.url, r.archiveUrl]));
}

/**
 * Look up everything a set of posts refers to.
 * @param {{blocks: Object[]}[]} posts
 * @param {{urls?: string[]}} [options] urls: other links shown with the posts (related posts)
 * @returns {Promise<{mentions: Object, shortform: Object, ownPosts: Object, archived: Object}>}
 */
export async function loadPostContext(posts, { urls = [] } = {}) {
  const [mentions, shortform, ownPosts] = await Promise.all([
    loadMentionedEntities(posts),
    loadReferencedShortform(posts),
    loadReferencedOwnPosts(posts),
  ]);
  const archived = await loadArchives([
    ...posts.flatMap((post) => extractUrlsFromBlocks(post?.blocks || [])),
    ...Object.values(shortform).map((entry) => entry.href),
    ...Object.values(ownPosts).map((entry) => entry.href),
    ...urls,
  ]);
  return { mentions, shortform, ownPosts, archived };
}

/**
 * A copy of a post ready for the site's renderer: mentions expanded, current reading entries
 * attached to article cards and roundups, and on every block `archived` (url -> Wayback copy).
 * Quotes get `contextUrl` when the post links to exactly one article (`quoteSource`), so they can
 * link to where they appear in it. Documents set to show their full passage get `fullPassage` on
 * the post's own page (`postPage`); everywhere else they show only their highlights.
 * @param {{blocks: Object[]}} post
 * @param {{mentions?: Object, shortform?: Object, ownPosts?: Object, archived?: Object}} context
 *   From loadPostContext
 * @param {{quoteSource?: string, postPage?: boolean}} [options]
 */
export function preparePostForDisplay(
  post,
  { mentions = {}, shortform = {}, ownPosts = {}, archived = {} } = {},
  { quoteSource, postPage = false } = {},
) {
  const expanded = expandMentionsInPost(post, mentions);
  const prepare = (block) => {
    const prepared = {
      ...attachEntries(block, { shortform, ownPosts }),
      archived,
    };
    if (prepared.type === 'quote' && quoteSource) {
      prepared.data = {
        ...prepared.data,
        contextUrl: textFragmentUrl(quoteSource, prepared.data.text),
      };
    }
    if (prepared.type === 'document') {
      prepared.fullPassage = postPage && prepared.data?.display === 'full';
    }
    if (prepared.type === 'comparison') {
      // Blocks in a comparison know it, for anything they show differently there
      const side = (slot) =>
        slot?.block
          ? { ...slot, block: { ...prepare(slot.block), inComparison: true } }
          : slot;
      prepared.data = {
        ...prepared.data,
        left: side(prepared.data.left),
        right: side(prepared.data.right),
      };
    }
    return prepared;
  };
  return { ...expanded, blocks: expanded.blocks.map(prepare) };
}

/**
 * A link to a passage in a page: the URL with a text fragment for the passage's first words.
 * @param {string} url
 * @param {string} html The passage
 */
export function textFragmentUrl(url, html) {
  const words = String(html || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&[a-z]+;|&#\d+;/gi, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 6)
    .join(' ');
  if (!words) {
    return url;
  }
  // "-" and "," mean something in a text fragment, so they're escaped too.
  const fragment = encodeURIComponent(words).replace(/-/g, '%2D');
  return `${url.split('#')[0]}#:~:text=${fragment}`;
}

// Current reading entries and own posts for article cards, and reading entries for roundups.
// (preparePostForDisplay reaches the blocks inside comparisons.)
function attachEntries(block, { shortform, ownPosts }) {
  if (block.type === 'article') {
    return {
      ...block,
      data: {
        ...block.data,
        entry: currentArticleEntry(block.data, { shortform, ownPosts }),
      },
    };
  }
  if (block.type === 'roundup') {
    return {
      ...block,
      data: {
        ...block.data,
        items: (block.data.items || []).map((item) => ({
          ...item,
          entry: shortform[String(item.ref)],
        })),
      },
    };
  }
  return block;
}
