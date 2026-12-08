import { getTagsByValue } from '../../backend/helpers/tagCache.js';

// The filtered lists (the reading lists and press) answer only the URLs they link to themselves.
// Their filters live in the URL, and a crawler that tried every combination (a dozen tags at once,
// unused parameters, pages past the end) could ask for endless pages, each missing the cache and
// querying the database, until the server fell behind. Anything else is a 404, or a redirect to
// the page's own URL when it's the same page asked for differently. Both are decided before the
// database is queried, apart from the last page, and the CDN caches them.

/**
 * The page number asked for: a whole number from 1, 1 when there's none, or null when it isn't
 * one ("abc", "0", "-2", "1.5").
 * @param {*} value req.query.page
 * @returns {?number}
 */
export function pageParam(value) {
  if (value === undefined) {
    return 1;
  }
  return /^[1-9]\d{0,5}$/.test(String(value)) ? Number(value) : null;
}

/**
 * Whether two URLs are the same page: the same path and parameters, in any order.
 * @param {string} a
 * @param {string} b
 */
export function sameListUrl(a, b) {
  const parts = (url) => {
    const { pathname, searchParams } = new URL(url, 'http://x');
    return [pathname, [...searchParams].map((pair) => pair.join('=')).sort()];
  };
  return JSON.stringify(parts(a)) === JSON.stringify(parts(b));
}

/**
 * Answer a request for a list page that isn't one of the list's own URLs. Returns true when the
 * request should go ahead; otherwise it has been answered with a 404, or a 301 to `href`.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {{tags: string[], page: ?number, href: string, book?: boolean}} options tags and page: as
 *   parsed from the query. href: the list's own URL for the filters asked for. book: the tags are
 *   book tags
 * @returns {Promise<boolean>}
 */
export async function checkListUrl(
  req,
  res,
  { tags, page, href, book = false },
) {
  if (
    tags.length > 1 ||
    page === null ||
    (tags.length && !(await getTagsByValue(tags, { book })).length)
  ) {
    res.status(404).render('404.pug');
    return false;
  }
  if (!sameListUrl(req.originalUrl, href)) {
    res.redirect(301, href);
    return false;
  }
  return true;
}

/**
 * Answer a page past the end of a list with a 404. Returns true when the page exists.
 * @param {import('express').Response} res
 * @param {number} page
 * @param {number} totalPages
 */
export function checkListPage(res, page, totalPages) {
  if (page > 1 && page > totalPages) {
    res.status(404).render('404.pug');
    return false;
  }
  return true;
}
