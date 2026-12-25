import {
  isOwnSite,
  postSlugFromTarget,
} from '../../../backend/helpers/webmentionPolicy.js';

describe('isOwnSite', () => {
  test.each([
    'https://www.citationneeded.news/justin-sun-world-liberty-state-court/',
    'https://citationneeded.news/',
    'https://influence.citationneeded.news/x',
    'https://www.mollywhite.net/micro/entry/abc',
    'https://www.web3isgoinggreat.com/?id=1',
    'https://www.mollywhite.net./feed',
  ])('%s is mine', (url) => {
    expect(isOwnSite(new URL(url))).toBe(true);
  });

  test.each([
    'https://example.com/post',
    'https://notcitationneeded.news/',
    'https://citationneeded.news.example.com/',
  ])('%s is not mine', (url) => {
    expect(isOwnSite(new URL(url))).toBe(false);
  });
});

describe('postSlugFromTarget', () => {
  test('finds the slug of a post', () => {
    expect(
      postSlugFromTarget(
        new URL('https://www.mollywhite.net/micro/entry/202610301811'),
      ),
    ).toBe('202610301811');
  });

  test('allows a trailing slash, query, and fragment', () => {
    expect(
      postSlugFromTarget(
        new URL('https://www.mollywhite.net/micro/entry/abc/?x=1#y'),
      ),
    ).toBe('abc');
  });

  test.each([
    'https://www.mollywhite.net/pgp/',
    'https://www.mollywhite.net/disclosures/',
    'https://www.mollywhite.net/micro/entry/',
    'https://www.mollywhite.net/micro/entry/abc/extra',
    'https://www.mollywhite.net/micro/entry/%E0%A4%A',
  ])('%s is not a post', (url) => {
    expect(postSlugFromTarget(new URL(url))).toBeNull();
  });
});
