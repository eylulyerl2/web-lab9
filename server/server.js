import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { translateDbError } from './errors.js';
import { Author } from './models/Author.js';
import { Book } from './models/Book.js';

const PORT = process.env.PORT || 3000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/readinglist';

const app = express();

function logger(req, res, next) {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`);
  next();
}

app.use(logger);
app.use(cors({ origin: CLIENT_ORIGIN }));
app.use(express.json());

// ---------- Helpers ----------

// mongoose.isObjectIdOrHexString accepts only real ObjectIds and 24-character hex strings.
// (mongoose.isValidObjectId would also accept any 12-character string, such as "aaaaaaaaaaaa".)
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

app.get('/api/books', async (req, res) => {
  const books = await Book.find().populate('author', AUTHOR_SUMMARY).sort({ createdAt: 1 });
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

app.get('/api/stats', async (req, res) => {
  const books = await Book.find({}, { read: 1, rating: 1, genre: 1 });
  const readCount = books.filter((book) => book.read).length;
  const ratings = books.filter((book) => book.rating !== null).map((book) => book.rating);
  const averageRating =
    ratings.length === 0
      ? null
      : Math.round((ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length) * 10) / 10;

  const byGenre = books.reduce(
    (counts, book) => ({ ...counts, [book.genre]: (counts[book.genre] ?? 0) + 1 }),
    {}
  );

  res.json({
    total: books.length,
    read: readCount,
    unread: books.length - readCount,
    averageRating,
    byGenre,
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