import { newEntryEntitiesError } from '../../../backend/helpers/entryEntities';

const id = '64b7f0c2a1b2c3d4e5f60718';

describe('newEntryEntitiesError', () => {
  it('accepts lists of entity IDs, and lists not sent', () => {
    expect(
      newEntryEntitiesError(
        { about: [id], authors: [id], people: undefined },
        true,
      ),
    ).toBeNull();
    expect(newEntryEntitiesError({ about: undefined }, false)).toBeNull();
  });

  it('refuses anything but a list of IDs', () => {
    expect(newEntryEntitiesError({ authors: id }, true)).toEqual(
      'authors must be a list of entities.',
    );
    expect(newEntryEntitiesError({ about: ['Coinbase'] }, true)).toEqual(
      'about must be a list of entities.',
    );
  });

  it('needs a feed entry to keep what the entry is about', () => {
    expect(newEntryEntitiesError({ about: [id] }, false)).toMatch(
      /post it to the feed/,
    );
    expect(newEntryEntitiesError({ about: [] }, false)).toBeNull();
    expect(newEntryEntitiesError({ authors: [id] }, false)).toBeNull();
  });
});
