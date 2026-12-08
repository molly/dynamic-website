import { pageParam, sameListUrl } from '../../../frontend/routes/listUrl';

describe('list URLs', () => {
  it('reads a page number, or rejects one that isn’t', () => {
    expect(pageParam(undefined)).toBe(1);
    expect(pageParam('1')).toBe(1);
    expect(pageParam('12')).toBe(12);
    for (const bad of ['abc', '0', '-2', '1.5', '01', '', ['2', '3']]) {
      expect(pageParam(bad)).toBeNull();
    }
  });

  it('treats the same parameters in any order as the same page', () => {
    // As the search form submits them, and as the list links to them
    expect(
      sameListUrl(
        '/reading/shortform?tags=tether&order=reverse&search=a+b',
        '/reading/shortform?tags=tether&search=a+b&order=reverse',
      ),
    ).toBe(true);
    expect(sameListUrl('/press', '/press')).toBe(true);
  });

  it('tells apart a different path, extra parameters or other values', () => {
    expect(sameListUrl('/press/', '/press')).toBe(false);
    expect(sameListUrl('/press?limit=50', '/press')).toBe(false);
    expect(sameListUrl('/press?order=old', '/press')).toBe(false);
    expect(sameListUrl('/press?tags=a&tags=b', '/press?tags=a')).toBe(false);
  });
});
