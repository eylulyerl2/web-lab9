import mongoose from 'mongoose';
import { toJSONOptions } from './toJSON.js';

export const ROLES = ['user', 'admin'];

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, 'email is required.'],
      trim: true,
      // Stored in lower case, so "Eylul@Example.com" and "eylul@example.com" are the same account.
      lowercase: true,
      maxlength: [254, 'email must be at most 254 characters long.'],
      // A plausible email: something@something.something, without spaces.
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'email must be a valid email address.'],
      unique: true,
    },
    passwordHash: {
      type: String,
      required: [true, 'passwordHash is required.'],
      // Not loaded by default: a query must ask for it with .select('+passwordHash').
      select: false,
    },
    role: {
      type: String,
      enum: {
        values: ROLES,
        message: `role must be one of: ${ROLES.join(', ')}.`,
      },
      default: 'user',
    },
  },
  {
    timestamps: true,
    strict: true,
    toJSON: toJSONOptions,
  }
);

export const User = mongoose.model('User', userSchema);