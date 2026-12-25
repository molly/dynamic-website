import { publicHttpAgent, publicHttpsAgent } from './publicAgents.js';

export const WEBMENTION_USER_AGENT =
  'MollyWhite.net webmentions (https://github.com/molly/dynamic-website)';

export const makeExternalRequestConfig = ({ headers = {} } = {}) => ({
  timeout: 5000,
  // Many ordinary blog/social pages exceed 100KB of HTML; cap at 5MB
  maxContentLength: 5 * 1024 * 1024,
  maxRedirects: 5,
  // Never fetch from this machine or its private network. The agents check where they connect, so
  // a proxy from the environment can't be used.
  httpAgent: publicHttpAgent,
  httpsAgent: publicHttpsAgent,
  proxy: false,
  headers: {
    'User-Agent': WEBMENTION_USER_AGENT,
    ...headers,
  },
});
