import crypto from 'node:crypto';
import { jest } from '@jest/globals';

const config = { ghostWebhookSecret: 'test-secret' };
jest.unstable_mockModule('../../../backend/config/auth.config.js', () => ({
  default: config,
}));

let validateGhostWebhook;
beforeAll(async () => {
  ({ validateGhostWebhook } = await import(
    '../../../backend/helpers/ghostAuth.js'
  ));
});

const body = { post: { current: { title: 'Issue 1', slug: 'issue-1' } } };

const sign = (payload, timestamp, secret = 'test-secret') => {
  const hash = crypto
    .createHmac('sha256', secret)
    .update(`${JSON.stringify(payload)}${timestamp}`)
    .digest('hex');
  return `sha256=${hash}, t=${timestamp}`;
};

// Runs the middleware; gives whether the request was let through, and the status if it wasn't
const validate = (header, payload = body) => {
  const result = { passed: false, status: null };
  const res = {
    status(code) {
      result.status = code;
      return this;
    },
    send() {
      return this;
    },
  };
  validateGhostWebhook({ get: () => header, body: payload }, res, () => {
    result.passed = true;
  });
  return result;
};

describe('validateGhostWebhook', () => {
  afterEach(() => {
    config.ghostWebhookSecret = 'test-secret';
  });

  it('accepts a correctly signed request', () => {
    expect(validate(sign(body, Date.now()))).toEqual({
      passed: true,
      status: null,
    });
  });

  it.each([
    ['no signature', () => undefined],
    ['a malformed signature', () => 'nonsense'],
    ['a truncated signature', () => `sha256=abcd, t=${Date.now()}`],
    ['the wrong secret', () => sign(body, Date.now(), 'other')],
    ['a different body', () => sign({ post: {} }, Date.now())],
    ['an old timestamp', () => sign(body, Date.now() - 6 * 60 * 1000)],
  ])('rejects a request with %s', (_, header) => {
    expect(validate(header())).toEqual({ passed: false, status: 403 });
  });

  it('responds with an error when no secret is configured', () => {
    config.ghostWebhookSecret = undefined;
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    expect(validate(sign(body, Date.now()))).toEqual({
      passed: false,
      status: 500,
    });
    log.mockRestore();
  });
});
