import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { User } from './models/User.js';

// Creates (or replaces) a single administrator from the environment.
// Administrator accounts are only created this way (or by "npm run seed"), never through the API.
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/readinglist';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const BCRYPT_COST = 12;

// Stop with a clear message before touching the database when a value is missing or not allowed.
if (!ADMIN_EMAIL || ADMIN_EMAIL.trim() === '') {
  console.error('ADMIN_EMAIL is missing. Set it in server/.env.');
  process.exit(1);
}
if (!ADMIN_PASSWORD) {
  console.error('ADMIN_PASSWORD is missing. Set it in server/.env.');
  process.exit(1);
}
if (ADMIN_PASSWORD.length < 8 || Buffer.byteLength(ADMIN_PASSWORD, 'utf8') > 72) {
  console.error('ADMIN_PASSWORD must be at least 8 characters and at most 72 bytes long.');
  process.exit(1);
}

async function seedAdmin() {
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await User.init();

  const email = ADMIN_EMAIL.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, BCRYPT_COST);

  // find -> change -> save(), so the schema validates the email. An existing account with this
  // email becomes the administrator with the new password; otherwise a new account is created.
  const existing = await User.findOne({ email });
  if (existing) {
    existing.set({ passwordHash, role: 'admin' });
    await existing.save();
    console.log(`Updated ${email}: role is now admin and the password was replaced.`);
  } else {
    await User.create({ email, passwordHash, role: 'admin' });
    console.log(`Created the administrator ${email}.`);
  }
}

try {
  await seedAdmin();
} catch (err) {
  console.error('Creating the administrator failed:', err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}