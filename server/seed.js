import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { Author } from './models/Author.js';
import { Book } from './models/Book.js';
import { User } from './models/User.js';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/readinglist';
// The password of every seeded account comes from the environment, never from the source code.
const SEED_PASSWORD = process.env.SEED_PASSWORD;
const BCRYPT_COST = 12;

const SEED_USERS = [
  { email: 'alice@example.com', role: 'user' },
  { email: 'bob@example.com', role: 'user' },
  { email: 'admin@example.com', role: 'admin' },
];

const SEED_AUTHORS = [
  { name: 'J.R.R. Tolkien', born: 1892 },
  { name: 'George Orwell', born: 1903 },
  { name: 'Frank Herbert', born: 1920 },
  { name: 'Ursula K. Le Guin', born: 1929 },
  { name: 'Carl Sagan', born: 1934 },
  { name: 'Stephen Hawking', born: 1942 },
  // An author without books, so deleting an author can be tested with a 204.
  { name: 'Isaac Asimov', born: 1920 },
];

// "author" and "owner" hold a name and an email here; they are replaced by the real ObjectIds before inserting.
// Alice and Bob both own "The Hobbit": the same title and author are allowed for two different users.
const SEED_BOOKS = [
  { owner: 'alice@example.com', title: 'The Hobbit', author: 'J.R.R. Tolkien', year: 1937, genre: 'fantasy', read: true, rating: 5, tags: ['classic', 'adventure'] },
  { owner: 'alice@example.com', title: 'The Fellowship of the Ring', author: 'J.R.R. Tolkien', year: 1954, genre: 'fantasy', read: false, tags: ['epic'] },
  { owner: 'alice@example.com', title: 'A Wizard of Earthsea', author: 'Ursula K. Le Guin', year: 1968, genre: 'fantasy', read: true, rating: 4, tags: ['magic', 'coming-of-age'] },
  { owner: 'alice@example.com', title: '1984', author: 'George Orwell', year: 1949, genre: 'fiction', read: true, rating: 4, tags: ['dystopia', 'classic', 'politics'] },
  { owner: 'alice@example.com', title: 'Animal Farm', author: 'George Orwell', year: 1945, genre: 'fiction', read: true, rating: 4 },
  { owner: 'bob@example.com', title: 'Dune', author: 'Frank Herbert', year: 1965, genre: 'fiction', read: false, tags: ['sci-fi', 'classic'] },
  { owner: 'bob@example.com', title: 'Cosmos', author: 'Carl Sagan', year: 1980, genre: 'science', read: true, rating: 4, tags: ['space'] },
  { owner: 'bob@example.com', title: 'A Brief History of Time', author: 'Stephen Hawking', year: 1988, genre: 'science', read: false },
  { owner: 'bob@example.com', title: 'The Hobbit', author: 'J.R.R. Tolkien', year: 1937, genre: 'fantasy', read: true, rating: 3 },
];

async function seed() {
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  console.log(`Connected to ${MONGODB_URI}`);

  // syncIndexes creates the indexes of the schemas and drops old ones that are no longer in a schema
  // (for example the previous unique index on title and author without the owner).
  await Promise.all([User.syncIndexes(), Author.syncIndexes(), Book.syncIndexes()]);

  // Empty all three collections, so the script can be run again and again.
  const deletedBooks = await Book.deleteMany({});
  const deletedAuthors = await Author.deleteMany({});
  const deletedUsers = await User.deleteMany({});
  console.log(
    `Removed ${deletedBooks.deletedCount} books, ${deletedAuthors.deletedCount} authors and ${deletedUsers.deletedCount} users.`
  );

  // Every account gets its own hash (bcrypt adds a random salt), all from the same seed password.
  const users = await User.insertMany(
    await Promise.all(
      SEED_USERS.map(async (user) => ({ ...user, passwordHash: await bcrypt.hash(SEED_PASSWORD, BCRYPT_COST) }))
    )
  );
  const userIdByEmail = new Map(users.map((user) => [user.email, user._id]));

  const authors = await Author.insertMany(SEED_AUTHORS);
  const authorIdByName = new Map(authors.map((author) => [author.name, author._id]));

  const books = await Book.insertMany(
    SEED_BOOKS.map((book) => ({
      ...book,
      owner: userIdByEmail.get(book.owner),
      author: authorIdByName.get(book.author),
    }))
  );

  console.log(`Inserted ${users.length} users, ${authors.length} authors and ${books.length} books.`);
  console.log(`Accounts: ${SEED_USERS.map((user) => `${user.email} (${user.role})`).join(', ')}`);
}

// Stop with a clear message before touching the database when the password is missing or too short.
if (!SEED_PASSWORD || SEED_PASSWORD.length < 8) {
  console.error('SEED_PASSWORD is missing or shorter than 8 characters. Set it in server/.env.');
  process.exit(1);
}

try {
  await seed();
} catch (err) {
  console.error('Seeding failed:', err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
  console.log('Disconnected from MongoDB.');
}