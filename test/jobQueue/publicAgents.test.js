import http from 'node:http';
import axios from 'axios';
import {
  BLOCKED_ADDRESS,
  isPublicAddress,
} from '../../jobQueue/publicAgents.js';
import { makeExternalRequestConfig } from '../../jobQueue/requestConfig.js';

describe('isPublicAddress', () => {
  test.each(['1.1.1.1', '172.32.0.1', '2606:4700:4700::1111'])(
    '%s is public',
    (address) => {
      expect(isPublicAddress(address)).toBe(true);
    },
  );

  test.each([
    '0.0.0.0',
    '10.1.2.3',
    '127.0.0.1',
    '169.254.169.254',
    '172.16.0.1',
    '192.168.1.1',
    '::',
    '::1',
    '::ffff:127.0.0.1',
    '64:ff9b::7f00:1',
    '2002:7f00:1::',
    'fc00::1',
    'fe80::1',
    'localhost',
  ])('%s is not public', (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });
});

describe('external requests', () => {
  let server;
  let port;
  let requests;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      requests.push(req.url);
      if (req.url === '/redirect') {
        res.writeHead(302, { Location: `https://127.0.0.1:${port}/private` });
      }
      res.end('private');
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    ({ port } = server.address());
  });
  beforeEach(() => {
    requests = [];
  });
  afterAll(() => new Promise((resolve) => server.close(resolve)));

  test.each(['127.0.0.1', 'localhost', '2130706433', '[::ffff:127.0.0.1]'])(
    'never reach %s',
    async (host) => {
      await expect(
        axios.get(`http://${host}:${port}/`, makeExternalRequestConfig()),
      ).rejects.toMatchObject({ code: BLOCKED_ADDRESS });
      expect(requests).toEqual([]);
    },
  );

  test('are checked again on redirect', async () => {
    // An ordinary agent for the first request, so that only the redirect is refused
    const config = { ...makeExternalRequestConfig(), httpAgent: undefined };
    await expect(
      axios.get(`http://127.0.0.1:${port}/redirect`, config),
    ).rejects.toMatchObject({ code: BLOCKED_ADDRESS });
    expect(requests).toEqual(['/redirect']);
  });
});
