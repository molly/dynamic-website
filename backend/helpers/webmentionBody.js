import { cleanHtml } from '../../api/helpers/html.js';

// Details of a webmention shown with a post. They come from the page that sent it, which could be
// anyone's, and the content and summary are rendered as HTML, so they're cleaned before they're
// stored.

const TEXT_FIELDS = ['author', 'type', 'published'];
const HTML_FIELDS = ['content', 'summary'];
const HTML_TAGS = [
  'a',
  'b',
  'blockquote',
  'br',
  'code',
  'em',
  'i',
  'li',
  'ol',
  'p',
  'pre',
  'strong',
  'ul',
];

const isWebUrl = (url) => {
  try {
    return ['http:', 'https:'].includes(new URL(url).protocol);
  } catch {
    return false;
  }
};

/**
 * The details that can be stored on a webmention, safe to show. Ones that are missing, or have
 * nothing left once cleaned, are left out.
 * @param {Object} body
 * @returns {Object}
 */
export const cleanWebmentionBody = (body) => {
  const cleaned = {};
  for (const field of TEXT_FIELDS) {
    cleaned[field] = body[field];
  }
  for (const field of HTML_FIELDS) {
    cleaned[field] = cleanHtml(body[field], HTML_TAGS).trim();
  }
  if (isWebUrl(body.authorUrl)) {
    cleaned.authorUrl = body.authorUrl;
  }
  return Object.fromEntries(
    Object.entries(cleaned).filter(([, value]) => value),
  );
};
