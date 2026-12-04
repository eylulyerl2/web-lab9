import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { translateDbError } from './errors.js';
import { Author } from './models/Author.js';
import { Book, GENRES } from './models/Book.js';

const PORT = process.env.PORT || 3000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/readinglist';
// The secret that signs the login tokens. It has no default on purpose: it must come from the environment.
const JWT_SECRET = process.env.JWT_SECRET;
const MIN_SECRET_LENGTH = 32;

const app = express();

function logger(req, res, next) {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`);
  next();
}

app.use(logger);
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

// ---------- Authors ----------

app.get('/api/authors', async (req, res) => {
  const authors = await Author.find().sort({ name: 1 }).collation({ locale: 'en' });
  res.json(authors);
});

app.get('/api/authors/:id', async (req, res) => {
  const { id } = req.params;
  if (!isValidId(id)) {
    return res.status(400).json({ error: `"${id}" is not a valid author id.` });
  }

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

app.patch('/api/authors/:id', async (req, res) => {
  const { id } = req.params;
  if (!isValidId(id)) {
    return res.status(400).json({ error: `"${id}" is not a valid author id.` });
  }

  // find -> change -> save(), so every schema validator runs on the whole document.
  const author = await Author.findById(id);
  if (!author) {
    return res.status(404).json({ error: `Author with id ${id} not found.` });
  }

  author.set(pickFields(req.body, AUTHOR_FIELDS));
  await author.save();
  res.json(author);
});

app.delete('/api/authors/:id', async (req, res) => {
  const { id } = req.params;
  if (!isValidId(id)) {
    return res.status(400).json({ error: `"${id}" is not a valid author id.` });
  }

  const author = await Author.findById(id);
  if (!author) {
    return res.status(404).json({ error: `Author with id ${id} not found.` });
  }

  // Referential integrity: MongoDB does not stop us from deleting an author who still has books.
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

// Sends 400 or 404 and returns null when the id is bad; otherwise returns the book document.
async function findBookOrRespond(req, res) {
  const { id } = req.params;
  if (!isValidId(id)) {
    res.status(400).json({ error: `"${id}" is not a valid book id.` });
    return null;
  }

  const book = await Book.findById(id);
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

  const { filter, sort, limit, skip } = parsed;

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

app.get('/api/books/:id', async (req, res) => {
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

  const book = await Book.create(data);
  await book.populate('author', AUTHOR_SUMMARY);
  res.status(201).location(`/api/books/${book.id}`).json(book);
});

app.put('/api/books/:id', async (req, res) => {
  const book = await findBookOrRespond(req, res);
  if (!book) return;

  const data = pickFields(req.body, BOOK_FIELDS);

  const authorError = await checkAuthor(data);
  if (authorError) {
    return res.status(400).json({ error: authorError });
  }

  // PUT replaces the whole book: required fields that are missing fail validation,
  // and optional fields that are missing go back to their defaults.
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

app.patch('/api/books/:id', async (req, res) => {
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

app.delete('/api/books/:id', async (req, res) => {
  const book = await findBookOrRespond(req, res);
  if (!book) return;

  await book.deleteOne();
  res.status(204).end();
});

// Statistics are computed by MongoDB itself with two aggregation pipelines, on every request.
// Both run at the same time: one for the totals, one for the number of books per genre.
app.get('/api/stats', async (req, res) => {
  const [totalsResult, genreGroups] = await Promise.all([
    Book.aggregate([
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