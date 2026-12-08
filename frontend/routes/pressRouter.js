import express from 'express';
import { getPaginatedAndFilteredFromDb } from '../../api/client.js';
import { tagText } from '../../api/helpers/listFilters.js';
import { pressPageKind } from '../../api/helpers/press.js';
import {
  groupPressByMonth,
  pressHref,
  pressTagChips,
} from '../../api/helpers/pressList.js';
import { ENTITY_SUMMARY_FIELDS } from '../../backend/helpers/entities.js';
import { drewOnLinks } from '../../backend/helpers/feedMeta.js';
import { pressAuthorHtml } from '../../backend/helpers/mentionMarkup.js';
import { loadArchives } from '../../backend/helpers/postContext.js';
import { Entity } from '../../backend/models/entity.model.js';
import { checkListPage, checkListUrl, pageParam } from './listUrl.js';

const router = express.Router();

router.get('/', async (req, res) => {
  const query = {
    tags: req.query.tags ? String(req.query.tags).split('-') : [],
    search: req.query.search ? String(req.query.search) : '',
    order: req.query.order === 'reverse' ? 'reverse' : '',
  };
  const page = pageParam(req.query.page);
  if (
    !(await checkListUrl(req, res, {
      tags: query.tags,
      page,
      href: pressHref({ ...query, page }),
    }))
  ) {
    return;
  }
  const results = await getPaginatedAndFilteredFromDb('press', req);
  if (!checkListPage(res, page, results.totalPages)) {
    return;
  }
  const archived = await loadArchives(results.results.map((a) => a.href));
  // Author entities, linked in place of the author as written
  const authorIds = results.results.flatMap((a) => a.authors || []);
  const [authors, drewOnById] = await Promise.all([
    authorIds.length
      ? Entity.find({ _id: { $in: authorIds } }, ENTITY_SUMMARY_FIELDS).lean()
      : [],
    // The post or issue of yours each piece drew on
    drewOnLinks(results.results.map((a) => a.drewOn)),
  ]);
  const byId = new Map(authors.map((e) => [String(e._id), e]));
  for (const article of results.results) {
    article.authorHtml = pressAuthorHtml({
      author: article.author,
      authors: (article.authors || []).map((id) => byId.get(String(id))),
    });
    article.pageKind = pressPageKind(article);
    article.drewOnLink = article.drewOn
      ? drewOnById.get(String(article.drewOn._id ?? article.drewOn)) || null
      : null;
  }
  res.render('press.pug', {
    query,
    months: groupPressByMonth(results.results),
    chips: pressTagChips(results.allTags, query),
    archived,
    totalResults: results.totalResults,
    isFiltered: Boolean(query.tags.length || query.search),
    clearHref: pressHref({ order: query.order }),
    newestHref: pressHref({ ...query, order: '' }),
    oldestHref: pressHref({ ...query, order: 'reverse' }),
    currentPage: page,
    totalPages: results.totalPages,
    pageHref: (n) => pressHref({ ...query, page: n }),
    tagHref: (tag) => pressHref({ tags: [tag.value] }),
    tagText,
  });
});

export default router;
