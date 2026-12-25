import express from 'express';
import {
  clientKey,
  loginLimiter,
  webmentionLimiter,
} from '../../../backend/helpers/rateLimits.js';

describe('clientKey', () => {
  test.each([
    ['203.0.113.9', '203.0.113.9'],
    ['::ffff:203.0.113.9', '203.0.113.9'],
    ['2001:db8:1:2:3:4:5:6', '2001:db8:1:2::/64'],
    ['2001:db8:1:2::9', '2001:db8:1:2::/64'],
    ['2001:db8::1', '2001:db8:0:0::/64'],
    ['::1', '0:0:0:0::/64'],
  ])('%s counts as %s', (ip, key) => {
    expect(clientKey(ip)).toBe(key);
  });
});

describe('limits', () => {
  let server;
  let url;

  beforeAll(async () => {
    const app = express();
    // Stands in for passport, which adds isAuthenticated to every request: ?ok=1 logs in. Like the
    // real one, both outcomes redirect.
    app.use((req, res, next) => {
      req.isAuthenticated = () => Boolean(req.user);
      next();
    });
    app.post('/login', loginLimiter(), (req, res) => {
      req.user = req.query.ok === '1' ? {} : null;
      res.redirect('/somewhere');
    });
    app.post('/webmention', webmentionLimiter(), (_, res) =>
      res.sendStatus(202),
    );
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', resolve);
    });
    url = `http://127.0.0.1:${server.address().port}`;
  });
  afterAll(() => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  });

  const statuses = async (path, times) => {
    const result = [];
    for (let i = 0; i < times; i++) {
      const res = await fetch(url + path, {
        method: 'POST',
        redirect: 'manual',
      });
      await res.text();
      result.push(res.status);
    }
    return result;
  };

  test('only failed logins count, and the 11th is refused', async () => {
    expect(await statuses('/login?ok=1', 12)).toEqual(Array(12).fill(302));
    expect(await statuses('/login', 11)).toEqual([...Array(10).fill(302), 429]);
  });

  test('the 61st webmention is refused', async () => {
    expect(await statuses('/webmention', 61)).toEqual([
      ...Array(60).fill(202),
      429,
    ]);
  });
});
