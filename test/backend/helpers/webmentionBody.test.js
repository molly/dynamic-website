// Imported one after the other: both use parse5, one with import and one with require, and Jest
// can't load an ES module both ways at once.
let parseWebmentionSource;
let cleanWebmentionBody;
beforeAll(async () => {
  ({ parseWebmentionSource } = await import(
    '../../../backend/helpers/parseWebmention.js'
  ));
  ({ cleanWebmentionBody } = await import(
    '../../../backend/helpers/webmentionBody.js'
  ));
});

const TARGET = 'https://www.mollywhite.net/micro/entry/1';

describe('cleanWebmentionBody', () => {
  test('removes scripts from a hostile page', () => {
    const html = `<div class="h-entry">
      <a class="u-in-reply-to" href="${TARGET}">re</a>
      <div class="p-author h-card"><a class="u-url p-name" href="javascript:alert(1)">N</a></div>
      <p class="p-summary">&lt;img src=x onerror=alert(2)&gt;Summary</p>
      <div class="e-content">Hi <img src=x onerror=alert(3)><script>alert(4)</script></div>
    </div>`;
    expect(
      cleanWebmentionBody(
        parseWebmentionSource({
          html,
          source: 'https://a.example/post',
          target: TARGET,
        }),
      ),
    ).toEqual({
      author: 'N',
      type: 'reply',
      content: 'Hi',
      summary: 'Summary',
    });
  });

  test('keeps ordinary formatting and links', () => {
    const body = {
      author: 'Jane',
      authorUrl: 'https://a.example/',
      type: 'reply',
      published: '2026-12-25T10:00:00-05:00',
      content:
        '<p>I <em>agree</em> with <a href="https://b.example/">this</a></p><blockquote>x</blockquote>',
    };
    expect(cleanWebmentionBody(body)).toEqual(body);
  });

  test('removes nested comments', () => {
    expect(cleanWebmentionBody({ content: '<p>a<!-- b --></p>' })).toEqual({
      content: '<p>a</p>',
    });
  });

  test('ignores fields that are not details', () => {
    expect(cleanWebmentionBody({ author: 'J', approved: true })).toEqual({
      author: 'J',
    });
  });
});
