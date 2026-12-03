// YouTube videos embedded on the site (a press appearance's youtubeUrl), from
// youtube-nocookie.com so the player sets no cookies until it's played.

const HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
]);

// Paths that name a video: /embed/ID, /shorts/ID, /live/ID, /v/ID
const VIDEO_PATH = /^\/(?:embed|shorts|live|v)\/([\w-]{11})(?:\/|$)/;

// A start time as YouTube writes it: "90", "90s" or "1h2m30s"
function startSeconds(value) {
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(
    String(value || ''),
  );
  if (!match) {
    return 0;
  }
  const [, h = 0, m = 0, s = 0] = match;
  return Number(h) * 3600 + Number(m) * 60 + Number(s);
}

/**
 * The video a YouTube link is to, and where it starts, or null when it isn't a link to one.
 * @param {string} url
 * @returns {?{id: string, start: number}}
 */
export function parseYoutubeUrl(url) {
  let parsed;
  try {
    parsed = new URL(String(url || ''));
  } catch {
    return null;
  }
  if (!/^https?:$/.test(parsed.protocol) || !HOSTS.has(parsed.hostname)) {
    return null;
  }
  let id = null;
  if (parsed.hostname === 'youtu.be') {
    id = /^\/([\w-]{11})$/.exec(parsed.pathname)?.[1];
  } else if (parsed.pathname === '/watch') {
    id = parsed.searchParams.get('v');
  } else {
    id = VIDEO_PATH.exec(parsed.pathname)?.[1];
  }
  if (!id || !/^[\w-]{11}$/.test(id)) {
    return null;
  }
  const start = startSeconds(
    parsed.searchParams.get('t') || parsed.searchParams.get('start'),
  );
  return { id, start };
}

/**
 * The player address for a YouTube link, or null when it isn't a link to a video.
 * @param {string} url
 * @returns {?string}
 */
export function youtubeEmbedUrl(url) {
  const video = parseYoutubeUrl(url);
  if (!video) {
    return null;
  }
  const start = video.start ? `?start=${video.start}` : '';
  return `https://www.youtube-nocookie.com/embed/${video.id}${start}`;
}
