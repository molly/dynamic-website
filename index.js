import express from 'express';
import fs from 'fs';
import https from 'https';
import config from './backend/config/auth.config.js';

import db from './backend/models/db.js';
import { mongoUri } from './backend/models/mongoUri.js';
import backendRouter from './backend/routes/backendRouter.js';
import webmentionRouter from './backend/routes/webmentionRouter.js';
import frontendRouter from './frontend/routes/frontendRouter.js';

import connectMongoSession from 'connect-mongodb-session';
import session from 'express-session';
import passport from 'passport';
import LocalStrategy from 'passport-local';
import User from './backend/models/user.model.js';
import { toISOWithoutMillis, webmentionTimestamp } from './pug/js/toISO.js';
import { siteLocals } from './api/helpers/siteLocals.js';
import logger from './backend/winston.js';

const PORT = process.env.PORT || 5001;

const app = express();

const MongoStore = connectMongoSession(session);
const sessionConfig = {
  secret: config.secret,
  cookie: {
    maxAge: 1000 * 60 * 60 * 24 * 7, // 1 week
  },
  resave: false,
  saveUninitialized: false,
  store: new MongoStore({
    uri: mongoUri(),
    collection: 'sessions',
  }),
};

if (process.argv[2] === 'prod') {
  app.set('trust proxy', 1);
  sessionConfig.cookie.secure = true;
}

app.use(session(sessionConfig));

passport.use(new LocalStrategy(User.authenticate()));
passport.serializeUser(User.serializeUser());
passport.deserializeUser(User.deserializeUser());

app.use(passport.initialize());
app.use(passport.session());

app.use('/static', express.static(new URL('dist', import.meta.url).pathname));

app.set('views', new URL('pug/views', import.meta.url).pathname);
app.set('view engine', new URL('pug', import.meta.url).pathname);
app.locals.toISOWithoutMillis = toISOWithoutMillis;
app.locals.webmentionTimestamp = webmentionTimestamp;
Object.assign(app.locals, siteLocals);

app.use('/dynamic-api', backendRouter);
app.use('/', frontendRouter);
app.use('/webmention', webmentionRouter);

// Errors from any route, including rejected promises from async handlers (Express 5 passes those
// here). API callers get JSON; everyone else gets the error page.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  logger.error(`${req.method} ${req.originalUrl} failed`, err);
  if (res.headersSent) {
    return next(err);
  }
  const status = err.status || err.statusCode || 500;
  if (
    req.path.startsWith('/dynamic-api') ||
    req.path.startsWith('/webmention')
  ) {
    res.status(status).json({
      error: status < 500 ? err.message : 'Internal server error',
    });
  } else {
    res.status(status).render(status === 404 ? '404.pug' : '500.pug');
  }
});

db.initialize().then(() => {
  let server;
  if (process.argv[2] === 'prod') {
    server = https
      .createServer(
        {
          key: fs.readFileSync(
            new URL(`${config.certPath}/privkey.pem`, import.meta.url),
          ),
          cert: fs.readFileSync(
            new URL(`${config.certPath}/cert.pem`, import.meta.url),
          ),
          ca: fs.readFileSync(
            new URL(`${config.certPath}/chain.pem`, import.meta.url),
          ),
        },
        app,
      )
      .listen(PORT);
  } else {
    server = app.listen(PORT);
  }

  // Stop taking new requests and let the ones in progress finish before closing the database, so
  // a restart doesn't fail requests partway through.
  const shutdown = () => {
    server.close(() => db.gracefulClose());
    server.closeIdleConnections();
  };
  process.on('SIGINT', shutdown).on('SIGTERM', shutdown);
});
