// Which incoming webmentions are worth keeping.

// My own sites. Their links to each other (newsletter footers, cross-links between projects)
// aren't mentions anyone else made, so webmentions from them are ignored. Subdomains count too.
const OWN_DOMAINS = [
  'mollywhite.net',
  'citationneeded.news',
  'web3isgoinggreat.com',
];

/**
 * Whether a URL is on one of my own sites.
 * @param {URL} url
 * @returns {boolean}
 */
export const isOwnSite = (url) => {
  // "example.com." is the same host as "example.com"
  const hostname = url.hostname.replace(/\.$/, '');
  return OWN_DOMAINS.some(
    (domain) => hostname === domain || hostname.endsWith(`.${domain}`),
  );
};

/**
 * The slug of the post a webmention target points to, or null if the target isn't a post.
 * Only posts show webmentions, so they're the only targets that accept them.
 * @param {URL} target
 * @returns {string|null}
 */
export const postSlugFromTarget = (target) => {
  const match = target.pathname.match(/^\/micro\/entry\/([^/]+)\/?$/);
  if (!match) {
    return null;
  }
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null; // Malformed escape, so not a real post's URL
  }
};
