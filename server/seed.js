import mongoose from 'mongoose';
import { Author } from './models/Author.js';
import { Book } from './models/Book.js';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/readinglist';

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

// "author" holds the author's name here; it is replaced by the real ObjectId before inserting.
const SEED_BOOKS = [
  { title: 'The Hobbit', author: 'J.R.R. Tolkien', year: 1937, genre: 'fantasy', read: true, rating: 5, tags: ['classic', 'adventure'] },
  { title: 'The Fellowship of the Ring', author: 'J.R.R. Tolkien', year: 1954, genre: 'fantasy', read: false, tags: ['epic'] },
  { title: 'A Wizard of Earthsea', author: 'Ursula K. Le Guin', year: 1968, genre: 'fantasy', read: true, rating: 4, tags: ['magic', 'coming-of-age'] },
  { title: '1984', author: 'George Orwell', year: 1949, genre: 'fiction', read: true, rating: 4, tags: ['dystopia', 'classic', 'politics'] },
  { title: 'Animal Farm', author: 'George Orwell', year: 1945, genre: 'fiction', read: true, rating: 4 },
  { title: 'Dune', author: 'Frank Herbert', year: 1965, genre: 'fiction', read: false, tags: ['sci-fi', 'classic'] },
  { title: 'Cosmos', author: 'Carl Sagan', year: 1980, genre: 'science', read: true, rating: 4, tags: ['space'] },
  { title: 'A Brief History of Time', author: 'Stephen Hawking', year: 1988, genre: 'science', read: false },
];

async function seed() {
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  console.log(`Connected to ${MONGODB_URI}`);

  // Make sure the unique indexes exist before inserting.
  await Author.init();
  await Book.init();

  // Empty both collections, so the script can be run again and again.
  const deletedBooks = await Book.deleteMany({});
  const deletedAuthors = await Author.deleteMany({});
  console.log(`Removed ${deletedBooks.deletedCount} books and ${deletedAuthors.deletedCount} authors.`);

  const authors = await Author.insertMany(SEED_AUTHORS);
  const idByName = new Map(authors.map((author) => [author.name, author._id]));

  const books = await Book.insertMany(
    SEED_BOOKS.map((book) => ({ ...book, author: idByName.get(book.author) }))
  );

  console.log(`Inserted ${authors.length} authors and ${books.length} books.`);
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