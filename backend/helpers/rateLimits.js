import { isIPv6 } from 'node:net';
import { rateLimit } from 'express-rate-limit';

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes

/**
 * Who a request counts against: its IP address, or for IPv6 the /64 network it's in, since a
 * single connection usually has a whole /64 to pick addresses from.
 * @param {string} ip
 * @returns {string}
 */
export const clientKey = (ip) => {
  if (!isIPv6(ip)) {
    return ip;
  }
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) {
    return mapped[1];
  }
  const [start, end] = ip.split('%')[0].split('::');
  const groups = start ? start.split(':') : [];
  if (end !== undefined) {
    const endGroups = end ? end.split(':') : [];
    while (groups.length + endGroups.length < 8) {
      groups.push('0');
    }
    groups.push(...endGroups);
  }
  const network = groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16));
  return `${network.join(':')}::/64`;
};

const limiter = (options) =>
  rateLimit({
    windowMs: WINDOW_MS,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => clientKey(req.ip),
    ...options,
  });

// Failed logins. Both outcomes can be redirects, so success is judged by whether it logged in.
export const loginLimiter = () =>
  limiter({
    limit: 10,
    skipSuccessfulRequests: true,
    requestWasSuccessful: (req) => req.isAuthenticated(),
    message: 'Too many failed logins. Try again in 15 minutes.',
  });

// Webmentions sent by other sites. Higher than the form's, because services like Bridgy send many
// sites' webmentions from the same address.
export const webmentionLimiter = () =>
  limiter({
    limit: 60,
    message: { error: 'Too many webmentions. Try again later.' },
  });

// Webmentions submitted with the form on a post
export const manualWebmentionLimiter = () =>
  limiter({
    limit: 10,
    message: { error: 'Too many webmentions. Try again later.' },
  });
