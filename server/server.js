import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { translateDbError } from './errors.js';
import { Author } from './models/Author.js';
import { Book, GENRES } from './models/Book.js';
import { EMAIL_PATTERN, User } from './models/User.js';
import { requestLogger } from './middleware/requestLogger.js';
import { validateId } from './middleware/validateId.js';
import { requireAuth, requireRole } from './middleware/auth.js';

const PORT = process.env.PORT || 3000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/readinglist';
// The secret that signs the login tokens. It has no default on purpose: it must come from the environment.
const JWT_SECRET = process.env.JWT_SECRET;
const MIN_SECRET_LENGTH = 32;
// How long a token is valid. A plain number means seconds; otherwise a time span such as "1h" or "15m".
const JWT_EXPIRES_IN = toExpiresIn(process.env.JWT_EXPIRES_IN || '1h');

// jsonwebtoken reads a string without a unit ("3600") as milliseconds, so plain numbers are turned into seconds.
function toExpiresIn(value) {
  return /^\d+$/.test(value) ? Number(value) : value;
}

const app = express();

app.use(requestLogger);
// exposedHeaders lets the browser's JavaScript read X-Total-Count (needed for paging).
app.use(cors({ origin: CLIENT_ORIGIN, exposedHeaders: ['X-Total-Count'] }));
app.use(express.json());

// ---------- Helpers ----------

// mongoose.isObjectIdOrHexString accepts only real ObjectIds and 24-character hex strings.
// It is stricter than mongoose.isValidObjectId, which accepts anything Mongoose can cast to an ObjectId
// (for example a whole document). For the string ids in our URLs both give the same answer.
function isValidId(id) {
  return mongoose.isObjectIdOrHexString(id);
}

// Copies only the allowed fields that are present in the body. Everything else (including "id") is ignored.
function pickFields(body, fields) {
  const source = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  return Object.fromEntries(fields.filter((field) => field in source).map((field) => [field, source[field]]));
}

const AUTHOR_FIELDS = ['name', 'born'];
const BOOK_FIELDS = ['title', 'author', 'year', 'genre', 'read', 'rating', 'tags'];

// ---------- Authentication (public) ----------

// bcrypt cost factor: 2^12 rounds, slow on purpose so that guessing passwords is expensive.
const BCRYPT_COST = 12;
const MIN_PASSWORD_LENGTH = 8;
// bcrypt only uses the first 72 bytes of a password, so longer passwords are refused instead of silently cut.
const MAX_PASSWORD_BYTES = 72;

// Checks that the email is a plausible address and that the password has an allowed length.
// Everything is checked before bcrypt runs, so an invalid request costs no hashing time.
// Returns a list of messages (empty when everything is fine). The password itself is never logged.
function checkCredentials(body) {
  const source = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const errors = [];

  if (typeof source.email !== 'string') {
    errors.push('email must be a string.');
  } else if (!EMAIL_PATTERN.test(source.email.trim())) {
    errors.push('email must be a valid email address.');
  }

  if (typeof source.password !== 'string') {
    errors.push('password must be a string.');
  } else {
    if (source.password.length < MIN_PASSWORD_LENGTH) {
      errors.push(`password must be at least ${MIN_PASSWORD_LENGTH} characters long.`);
    }
    if (Buffer.byteLength(source.password, 'utf8') > MAX_PASSWORD_BYTES) {
      errors.push(`password must be at most ${MAX_PASSWORD_BYTES} bytes long.`);
    }
  }

  return errors;
}

app.post('/api/auth/register', async (req, res) => {
  const errors = checkCredentials(req.body);
  if (errors.length > 0) {
    return res.status(400).json({ error: 'Validation failed.', details: errors });
  }

  const { email, password } = req.body;
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

  // Only email and passwordHash are used: a "role" (or any other field) in the body is ignored,
  // so every new account is a normal user. A duplicate email fails on the unique index (11000 -> 409).
  const user = await User.create({ email, passwordHash });

  // toJSON removes passwordHash, so the response contains no hash.
  res.status(201).json(user);
});

// A hash of a random password, compared against when the email is unknown. Then an unknown email
// takes as long as a wrong password, so the response time does not reveal which emails exist.
const DUMMY_HASH = await bcrypt.hash('not-a-real-password-only-for-timing', BCRYPT_COST);

// The same answer for an unknown email and for a wrong password: same status, same message, same header.
function sendInvalidCredentials(res) {
  res.set('WWW-Authenticate', 'Bearer');
  return res.status(401).json({ error: 'Invalid email or password.' });
}

app.post('/api/auth/login', async (req, res) => {
  const source = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
  const errors = [];
  if (typeof source.email !== 'string') errors.push('email must be a string.');
  if (typeof source.password !== 'string') errors.push('password must be a string.');
  if (errors.length > 0) {
    return res.status(400).json({ error: 'Validation failed.', details: errors });
  }

  // Emails are stored in lower case, so the comparison is case-insensitive.
  // passwordHash is excluded by default (select: false), so it has to be asked for here.
  const user = await User.findOne({ email: source.email.trim().toLowerCase() }).select('+passwordHash');

  // bcrypt.compare runs in both cases, so both take about the same time.
  const passwordOk = await bcrypt.compare(source.password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !passwordOk) {
    return sendInvalidCredentials(res);
  }

  // The payload holds only the user's id (as "sub") and the role: no email and no hash.
  // jwt.sign also adds "iat" (issued at) and "exp" (expiry).
  const token = jwt.sign({ role: user.role }, JWT_SECRET, {
    algorithm: 'HS256',
    subject: String(user._id),
    expiresIn: JWT_EXPIRES_IN,
  });

  res.json({ token, user });
});

// ---------- Everything below needs a valid token ----------

// requireAuth is applied to whole path prefixes, so any route added later under these paths
// is protected automatically. The public auth routes above are registered before these lines,
// and cors() and express.json() before them too, so a preflight request never needs a token.
app.use('/api/me', requireAuth);
app.use('/api/books', requireAuth);
app.use('/api/authors', requireAuth);
app.use('/api/stats', requireAuth);

// The user the token belongs to (loaded by requireAuth, without passwordHash).
app.get('/api/me', (req, res) => {
  res.json(req.user);
});

// ---------- Authors ----------
// Any logged-in user may list, read and add authors; only an admin may change or delete one.

app.get('/api/authors', async (req, res) => {
  const authors = await Author.find().sort({ name: 1 }).collation({ locale: 'en' });
  res.json(authors);
});

app.get('/api/authors/:id', validateId, async (req, res) => {
  const { id } = req.params;

  const author = await Author.findById(id);
  if (!author) {
    return res.status(404).json({ error: `Author with id ${id} not found.` });
  }

  res.json(author);
});

app.post('/api/authors', async (req, res) => {
  const author = await Author.create(pickFields(req.body, AUTHOR_FIELDS));
  res.status(201).location(`/api/authors/${author.id}`).json(author);
});

app.patch('/api/authors/:id', requireRole('admin'), validateId, async (req, res) => {
  const { id } = req.params;

  // find -> change -> save(), so every schema validator runs on the whole document.
  const author = await Author.findById(id);
  if (!author) {
    return res.status(404).json({ error: `Author with id ${id} not found.` });
  }

  author.set(pickFields(req.body, AUTHOR_FIELDS));
  await author.save();
  res.json(author);
});

app.delete('/api/authors/:id', requireRole('admin'), validateId, async (req, res) => {
  const { id } = req.params;

  const author = await Author.findById(id);
  if (!author) {
    return res.status(404).json({ error: `Author with id ${id} not found.` });
  }

  // Referential integrity: MongoDB does not stop us from deleting an author who still has books.
  // This count deliberately looks at the books of every user, not only the caller's.
  const bookCount = await Book.countDocuments({ author: author._id });
  if (bookCount > 0) {
    return res.status(409).json({
      error: `Cannot delete "${author.name}": the author still has ${bookCount} book(s).`,
    });
  }

  await author.deleteOne();
  res.status(204).end();
});

// ---------- Books ----------

// Only the author's id and name are shown inside a book.
const AUTHOR_SUMMARY = 'name';

// Looks for the book with this id AND the caller as owner. A book that does not exist and a book
// of another user give exactly the same 404, so a client cannot tell them apart.
// (A malformed id never gets here: validateId has already answered 400.)
async function findBookOrRespond(req, res) {
  const { id } = req.params;
  const book = await Book.findOne({ _id: id, owner: req.user._id });
  if (!book) {
    res.status(404).json({ error: `Book with id ${id} not found.` });
    return null;
  }

  return book;
}

// Returns an error message when "author" is sent but is not the id of an existing author.
// A missing author is left to the schema ("author is required.").
async function checkAuthor(data) {
  if (!('author' in data) || data.author === null || data.author === undefined) {
    return null;
  }
  if (!isValidId(data.author) || !(await Author.exists({ _id: data.author }))) {
    return 'author must be the id of an existing author.';
  }
  return null;
}

const SORT_FIELDS = ['title', 'year', 'rating', 'createdAt'];
const MAX_LIMIT = 50;
const DEFAULT_LIMIT = 10;

// Escapes characters that have a special meaning in a regular expression, so "c++" or "a.b" are searched literally.
function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parsePositiveInteger(value) {
  return /^[1-9]\d*$/.test(value) ? Number(value) : null;
}

// Checks the query string of GET /api/books and turns it into a MongoDB filter, sort and paging values.
// Returns { errors } when something is invalid.
function parseBookQuery(query) {
  const errors = [];

  for (const [name, value] of Object.entries(query)) {
    if (Array.isArray(value)) {
      errors.push(`Query parameter "${name}" must not be repeated.`);
    }
  }
  if (errors.length > 0) return { errors };

  const filter = {};

  if (query.genre !== undefined) {
    if (GENRES.includes(query.genre)) filter.genre = query.genre;
    else errors.push(`genre must be one of: ${GENRES.join(', ')}.`);
  }

  if (query.read !== undefined) {
    if (query.read === 'true' || query.read === 'false') filter.read = query.read === 'true';
    else errors.push('read must be true or false.');
  }

  if (query.author !== undefined) {
    if (isValidId(query.author)) filter.author = query.author;
    else errors.push('author must be a valid author id.');
  }

  if (query.tag !== undefined) {
    const tag = query.tag.trim().toLowerCase();
    if (tag.length >= 1 && tag.length <= 20) filter.tags = tag;
    else errors.push('tag must be 1 to 20 characters long.');
  }

  if (query.q !== undefined && query.q.trim() !== '') {
    filter.title = { $regex: escapeRegex(query.q.trim()), $options: 'i' };
  }

  const sortField = query.sort ?? 'createdAt';
  if (!SORT_FIELDS.includes(sortField)) {
    errors.push(`sort must be one of: ${SORT_FIELDS.join(', ')}.`);
  }

  const order = query.order ?? 'asc';
  if (order !== 'asc' && order !== 'desc') {
    errors.push('order must be asc or desc.');
  }

  const limit = query.limit === undefined ? DEFAULT_LIMIT : parsePositiveInteger(query.limit);
  if (limit === null || limit > MAX_LIMIT) {
    errors.push(`limit must be an integer from 1 to ${MAX_LIMIT}.`);
  }

  const page = query.page === undefined ? 1 : parsePositiveInteger(query.page);
  if (page === null) {
    errors.push('page must be a positive integer.');
  }

  if (errors.length > 0) return { errors };

  const direction = order === 'desc' ? -1 : 1;
  // _id as a second key keeps the order stable, so no book appears on two pages.
  const sort = { [sortField]: direction, _id: direction };

  return { filter, sort, limit, skip: (page - 1) * limit };
}

app.get('/api/books', async (req, res) => {
  const parsed = parseBookQuery(req.query);
  if (parsed.errors) {
    return res.status(400).json({ error: 'Invalid query parameters.', details: parsed.errors });
  }

  const { sort, limit, skip } = parsed;
  // Only the caller's books: the owner always comes from the token, never from the query string.
  const filter = { ...parsed.filter, owner: req.user._id };

  // The page and the total count (same filter, no paging) are fetched at the same time.
  const [books, total] = await Promise.all([
    Book.find(filter)
      .collation({ locale: 'en' })
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .populate('author', AUTHOR_SUMMARY),
    Book.countDocuments(filter),
  ]);

  res.set('X-Total-Count', String(total));
  res.json(books);
});

app.get('/api/books/:id', validateId, async (req, res) => {
  const book = await findBookOrRespond(req, res);
  if (!book) return;

  await book.populate('author', AUTHOR_SUMMARY);
  res.json(book);
});

app.post('/api/books', async (req, res) => {
  const data = pickFields(req.body, BOOK_FIELDS);

  const authorError = await checkAuthor(data);
  if (authorError) {
    return res.status(400).json({ error: authorError });
  }

  // The owner is the authenticated user. "owner" is not in BOOK_FIELDS, so an owner in the body is ignored.
  const book = await Book.create({ ...data, owner: req.user._id });
  await book.populate('author', AUTHOR_SUMMARY);
  res.status(201).location(`/api/books/${book.id}`).json(book);
});

app.put('/api/books/:id', validateId, async (req, res) => {
  const book = await findBookOrRespond(req, res);
  if (!book) return;

  const data = pickFields(req.body, BOOK_FIELDS);

  const authorError = await checkAuthor(data);
  if (authorError) {
    return res.status(400).json({ error: authorError });
  }

  // PUT replaces the whole book: required fields that are missing fail validation,
  // and optional fields that are missing go back to their defaults. The owner is not touched.
  book.set({
    title: undefined,
    author: undefined,
    year: undefined,
    genre: 'other',
    read: false,
    rating: null,
    tags: [],
    ...data,
  });
  await book.save();

  await book.populate('author', AUTHOR_SUMMARY);
  res.json(book);
});

app.patch('/api/books/:id', validateId, async (req, res) => {
  const book = await findBookOrRespond(req, res);
  if (!book) return;

  const data = pickFields(req.body, BOOK_FIELDS);

  const authorError = await checkAuthor(data);
  if (authorError) {
    return res.status(400).json({ error: authorError });
  }

  // find -> change -> save(): the whole book is validated, so the rating rule
  // also works when only "read" or only "rating" is sent.
  book.set(data);
  await book.save();

  await book.populate('author', AUTHOR_SUMMARY);
  res.json(book);
});

app.delete('/api/books/:id', validateId, async (req, res) => {
  const book = await findBookOrRespond(req, res);
  if (!book) return;

  await book.deleteOne();
  res.status(204).end();
});

// Statistics are computed by MongoDB itself with two aggregation pipelines, on every request,
// and only from the caller's own books ($match on the owner comes first).
// Both run at the same time: one for the totals, one for the number of books per genre.
app.get('/api/stats', async (req, res) => {
  const ownBooks = { $match: { owner: req.user._id } };

  const [totalsResult, genreGroups] = await Promise.all([
    Book.aggregate([
      ownBooks,
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          read: { $sum: { $cond: ['$read', 1, 0] } },
          // $avg ignores null, so unrated books do not count.
          averageRating: { $avg: '$rating' },
        },
      },
    ]),
    Book.aggregate([
      ownBooks,
      { $group: { _id: '$genre', count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
    ]),
  ]);

  // With no books, $group returns no document at all.
  const totals = totalsResult[0] ?? { total: 0, read: 0, averageRating: null };

  res.json({
    total: totals.total,
    read: totals.read,
    unread: totals.total - totals.read,
    averageRating: totals.averageRating === null ? null : Math.round(totals.averageRating * 10) / 10,
    byGenre: Object.fromEntries(genreGroups.map((group) => [group._id, group.count])),
  });
});

// Deliberately throws inside an async handler to prove the error middleware works.
app.get('/api/crash', async () => {
  throw new Error('Deliberate crash for testing the error handler');
});

// 404 fallback for every path that matched no route.
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Error-handling middleware: four parameters, registered after all routes.
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Malformed JSON in request body.' });
  }

  // ValidationError, CastError and duplicate keys become 400 or 409.
  const translated = translateDbError(err);
  if (translated && !res.headersSent) {
    return res.status(translated.status).json(translated.body);
  }

  // Anything else is a real server error.
  console.error(err);

  if (res.headersSent) {
    return next(err);
  }

  res.status(500).json({ error: 'Something went wrong' });
});

// Connect to MongoDB first; only start listening when the database is reachable.
async function start() {
  // Refuse to start without a strong enough JWT secret (the secret itself is never logged).
  if (!JWT_SECRET || JWT_SECRET.length < MIN_SECRET_LENGTH) {
    console.error(`JWT_SECRET is missing or shorter than ${MIN_SECRET_LENGTH} characters.`);
    console.error('Set a long random value in server/.env (see server/.env.example).');
    process.exit(1);
  }

  try {
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    console.log(`Connected to MongoDB: ${mongoose.connection.host}:${mongoose.connection.port}/${mongoose.connection.name}`);
    // Make sure every unique index exists before the first request can arrive.
    await Promise.all([Author.init(), Book.init(), User.init()]);
  } catch (err) {
    console.error(`Could not connect to MongoDB at ${MONGODB_URI}`);
    console.error(`Reason: ${err.message}`);
    console.error('Is the database running? Start it with: docker compose up -d');
    process.exit(1);
  }

  app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
    console.log(`Allowed client origin: ${CLIENT_ORIGIN}`);
  });
}

start();