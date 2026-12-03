import { parseYoutubeUrl, youtubeEmbedUrl } from '../../../api/helpers/youtube';

describe('YouTube links', () => {
  it('finds the video in each kind of link', () => {
    for (const url of [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtube.com/watch?v=dQw4w9WgXcQ&list=PL123',
      'https://m.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtu.be/dQw4w9WgXcQ',
      'https://www.youtube.com/shorts/dQw4w9WgXcQ',
      'https://www.youtube.com/live/dQw4w9WgXcQ?si=abc',
      'https://www.youtube.com/embed/dQw4w9WgXcQ',
    ]) {
      expect(parseYoutubeUrl(url)).toEqual({ id: 'dQw4w9WgXcQ', start: 0 });
    }
  });

  it('keeps where it starts', () => {
    expect(parseYoutubeUrl('https://youtu.be/dQw4w9WgXcQ?t=90')).toEqual({
      id: 'dQw4w9WgXcQ',
      start: 90,
    });
    expect(
      youtubeEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s'),
    ).toEqual('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=90');
    expect(youtubeEmbedUrl('https://youtu.be/dQw4w9WgXcQ')).toEqual(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    );
  });

  it('is null for links that are not to a video', () => {
    for (const url of [
      '',
      undefined,
      'not a url',
      'https://www.youtube.com/@mollywhite',
      'https://www.youtube.com/channel/UC123',
      'https://www.youtube.com/watch?v=short',
      'https://notyoutube.com/watch?v=dQw4w9WgXcQ',
      'javascript:alert(1)',
    ]) {
      expect(parseYoutubeUrl(url)).toBeNull();
      expect(youtubeEmbedUrl(url)).toBeNull();
    }
  });
});
