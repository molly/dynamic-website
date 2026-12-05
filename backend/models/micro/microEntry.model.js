import { sendWebmentions } from '../../helpers/webmentions.js';
import db from '../db.js';
import {
  MICRO_ENTRY_COLLECTION,
  MicroEntrySchema,
} from './microEntry.schema.js';

// RSS is regenerated after a save. It's imported then, not up front: it reads the site through
// the API, which uses these models, so a static import would make the models depend on themselves.
const rss = () => import('../../helpers/rss.js');

MicroEntrySchema.pre('save', async function () {
  await sendWebmentions(this);
});

// Generate RSS after each save.
// Don't need to wait for it to complete.
MicroEntrySchema.post('save', function () {
  rss().then(({ generateRssForFeed, generateRssForMicro }) => {
    generateRssForFeed();
    generateRssForMicro();
  });
});

export default db.connection.model(
  'MicroEntry',
  MicroEntrySchema,
  MICRO_ENTRY_COLLECTION,
);
