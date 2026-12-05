import { renderArticle } from '../../../api/helpers/blocks';
import { quoteSource } from '../../../api/micro';
import {
  ownPostCard,
  preparePostForDisplay,
} from '../../../backend/helpers/postContext';

const SITE = 'https://www.mollywhite.net';
const MICRO = {
  _id: 'f1',
  __t: 'FeedEntryMicro',
  createdAt: new Date('2026-10-31T02:00:00Z'), // Oct 30 in New York
  micro: {
    slug: 'abc',
    post: {
      blocks: [
        { type: 'paragraph', data: { text: 'The <b>SEC</b>…' } },
        {
          type: 'image',
          data: {
            file: { url: 'https://storage.example/a.png' },
            alt: 'A chart',
          },
        },
      ],
    },
  },
};
const ISSUE = {
  _id: 'f2',
  __t: 'FeedEntryCitationNeeded',
  title: 'Issue 99',
  slug: 'issue-99',
  image: 'https://cn.example/i.jpg',
  imageAlt: 'People on a stage',
  excerpt: '<p>Now the loan is in trouble.</p>',
  createdAt: new Date('2026-11-02T15:00:00Z'),
};
const PRESS = {
  _id: 'f3',
  __t: 'FeedEntryPress',
  press: {
    title: 'My op-ed',
    href: 'https://news.example/op-ed',
    work: 'The Example',
  },
};

describe('ownPostCard', () => {
  it('names an untitled micro post by its first words, with its first picture', () => {
    expect(ownPostCard(MICRO)).toEqual({
      title: 'The SEC…',
      href: '/micro/entry/abc',
      image: 'https://storage.example/a.png',
      imageAlt: 'A chart',
      dek: '',
    });
    expect(ownPostCard(MICRO, { site: SITE }).href).toBe(
      `${SITE}/micro/entry/abc`,
    );
  });

  it('puts the start of a titled micro post under its title', () => {
    const card = ownPostCard({
      ...MICRO,
      micro: { ...MICRO.micro, title: 'On the SEC' },
    });
    expect(card).toMatchObject({ title: 'On the SEC', dek: 'The SEC…' });
  });

  it('shows a newsletter issue with its picture and excerpt', () => {
    expect(ownPostCard(ISSUE, { site: SITE })).toEqual({
      title: 'Issue 99',
      href: 'https://www.citationneeded.news/issue-99',
      image: 'https://cn.example/i.jpg',
      imageAlt: 'People on a stage',
      dek: 'Now the loan is in trouble.',
    });
  });

  it('gives a press piece’s outlet as its line', () => {
    expect(ownPostCard(PRESS)).toMatchObject({
      title: 'My op-ed',
      href: 'https://news.example/op-ed',
      image: null,
      dek: 'The Example',
    });
  });
});

describe('an article card linking to your own post', () => {
  const block = {
    type: 'article',
    data: {
      ref: 'f2',
      model: 'FeedEntry',
      excerpts: ['A line from it'],
      snapshot: { title: 'Old', href: 'https://www.citationneeded.news/old' },
    },
  };
  const context = { ownPosts: { f2: ownPostCard(ISSUE) } };

  it('looks like a follow-up card, with the issue as it is now', () => {
    const [prepared] = preparePostForDisplay(
      { blocks: [block] },
      context,
    ).blocks;
    const html = renderArticle(prepared);
    expect(html).toContain('<aside class="own-post-card">');
    expect(html).toContain(
      '<a class="followup" href="https://www.citationneeded.news/issue-99"><img src="https://cn.example/i.jpg" alt="People on a stage" loading="lazy"><span class="followup-text"><span class="followup-title">Issue 99</span><span class="followup-dek">Now the loan is in trouble.</span></span></a>',
    );
    expect(html).toContain(
      '<blockquote class="article-card-excerpt"><p>A line from it</p></blockquote>',
    );
    expect(html).not.toContain('article-card-meta');
  });

  it('isn’t confused with a reading entry that has the same id', () => {
    const [prepared] = preparePostForDisplay(
      { blocks: [block] },
      { ...context, shortform: { f2: { title: 'A reading entry' } } },
    ).blocks;
    expect(prepared.data.entry.title).toBe('Issue 99');
  });

  it('falls back to the snapshot when the post is gone', () => {
    const [prepared] = preparePostForDisplay({ blocks: [block] }, {}).blocks;
    expect(renderArticle(prepared)).toContain(
      '<span class="followup-title">Old</span>',
    );
  });

  it('is where the post’s quotes come from', () => {
    expect(quoteSource({ post: { blocks: [block] } }, context)).toBe(
      'https://www.citationneeded.news/issue-99',
    );
  });
});
