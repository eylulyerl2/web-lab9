import mongoose from 'mongoose';
import { toJSONOptions } from './toJSON.js';

export const GENRES = ['fiction', 'non-fiction', 'science', 'history', 'fantasy', 'other'];
export const MAX_TAGS = 5;

const currentYear = () => new Date().getFullYear();

const bookSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'title is required.'],
      trim: true,
      minlength: [1, 'title must be 1 to 100 characters long.'],
      maxlength: [100, 'title must be 1 to 100 characters long.'],
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Author',
      required: [true, 'author is required.'],
    },
    year: {
      type: Number,
      required: [true, 'year is required.'],
      validate: {
        validator: (value) => Number.isInteger(value) && value >= 1000 && value <= currentYear(),
        message: () => `year must be an integer between 1000 and ${currentYear()}.`,
      },
    },
    genre: {
      type: String,
      enum: {
        values: GENRES,
        message: `genre must be one of: ${GENRES.join(', ')}.`,
      },
      default: 'other',
    },
    read: {
      type: Boolean,
      default: false,
    },
    rating: {
      type: Number,
      default: null,
      validate: [
        {
          validator: (value) => value === null || (Number.isInteger(value) && value >= 1 && value <= 5),
          message: 'rating must be an integer from 1 to 5, or null.',
        },
        {
          // "this" is the whole document, so the rule also works when only "read" changes.
          validator: function (value) {
            return value === null || this.read === true;
          },
          message: 'rating is only allowed when read is true.',
        },
      ],
    },
    tags: {
      type: [
        {
          type: String,
          trim: true,
          lowercase: true,
          minlength: [1, 'each tag must be 1 to 20 characters long.'],
          maxlength: [20, 'each tag must be 1 to 20 characters long.'],
        },
      ],
      validate: {
        validator: (tags) => tags.length <= MAX_TAGS,
        message: `a book can have at most ${MAX_TAGS} tags.`,
      },
    },
  },
  {
    timestamps: true,
    strict: true,
    toJSON: toJSONOptions,
  }
);

// Two books may not have the same title and author.
// The collation with strength 2 makes the comparison case-insensitive ("Dune" equals "dune").
bookSchema.index(
  { title: 1, author: 1 },
  { unique: true, collation: { locale: 'en', strength: 2 } }
);

export const Book = mongoose.model('Book', bookSchema);