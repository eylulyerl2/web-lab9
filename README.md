# Assignment 10 – Reading List with MongoDB

The Reading List application from Assignment 9, now with a real database. The books are stored in **MongoDB** (run locally with **Docker Compose**) through **Mongoose**, so they survive a restart. Every book references an **author**, and authors have their own resource. The React client keeps the same features and adds authors, tags and paging.

This assignment continues in the same repository. The last commit of Assignment 9 is tagged `assignment9-final`; the commits for Assignment 10 are the ones after that tag.

## How to Install and Run

Requirements: Node.js (LTS), npm and Docker Desktop. Use three terminals: one for the database commands, one for the server and one for the client.

### 1. Database (MongoDB in Docker)

From the repository root:

```bash
docker compose up -d
```

`compose.yaml` defines one service, `mongo`:

| Setting | Value | Why |
|---|---|---|
| Image | `mongo:8` | Pinned to a major version |
| Port | `127.0.0.1:27017:27017` | Published to this computer only, not to the network |
| Volume | `mongo-data:/data/db` | Named volume, so the data survives `docker compose down` |

Useful commands: `docker compose ps` (status), `docker compose logs mongo` (database logs), `docker compose stop` / `start`, and `docker compose exec mongo mongosh readinglist` (a shell inside the container).

### 2. Server (port 3000)

```bash
cd server
npm install
copy .env.example .env      # macOS/Linux: cp .env.example .env
npm run seed
npm run dev
```

| Script | Command | Meaning |
|---|---|---|
| `npm start` | `node --env-file=.env server.js` | Runs the API |
| `npm run dev` | `node --watch --env-file=.env server.js` | Same, restarts on every change |
| `npm run seed` | `node --env-file=.env seed.js` | Empties both collections and inserts 7 authors and 8 books |

The seed script is safe to run again and again: it deletes everything first, then inserts the same data, and it disconnects when it finishes. The seed data gives exactly the example statistics of the assignment (8 books, 5 read, average rating 4.2). One author (Isaac Asimov) has no books, so deleting an author can be tested.

Environment variables (`server/.env`, documented in `server/.env.example`):

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | Port the API listens on |
| `CLIENT_ORIGIN` | `http://localhost:5173` | The only origin allowed by CORS |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/readinglist` | MongoDB connection string |

The server **connects to MongoDB before it listens**. If the database cannot be reached within 5 seconds (`serverSelectionTimeoutMS`), it prints a clear message and exits with code 1:

```
Could not connect to MongoDB at mongodb://127.0.0.1:27017/readinglist
Reason: connect ECONNREFUSED 127.0.0.1:27017
Is the database running? Start it with: docker compose up -d
```

### 3. Client (port 5173)

```bash
cd client
npm install
copy .env.example .env      # macOS/Linux: cp .env.example .env
npm run dev
```

Then open <http://localhost:5173>.

| Variable | Example | Meaning |
|---|---|---|
| `VITE_API_URL` | `http://localhost:3000` | Base URL of the API, read with `import.meta.env.VITE_API_URL` |

No `.env` file is committed (both are listed in `.gitignore`); the `.env.example` files document every variable with placeholder values.

## File Organization

```
/assignment10 (same repository as Assignment 9)
├── compose.yaml                # MongoDB service: mongo:8, local port only, named volume
├── server/
│   ├── models/
│   │   ├── Author.js           # Author schema: name (unique), born, timestamps
│   │   ├── Book.js             # Book schema: rules, rating validator, tags, unique index
│   │   └── toJSON.js           # Shared toJSON transform: _id -> id, no __v
│   ├── server.js               # Express app: connection, routes, query parsing, error middleware
│   ├── errors.js               # translateDbError(): ValidationError/CastError -> 400, 11000 -> 409
│   ├── seed.js                 # npm run seed
│   ├── .env.example
│   ├── package.json            # "type": "module", start/dev/seed scripts
│   └── package-lock.json
├── client/
│   ├── src/
│   │   ├── api/
│   │   │   ├── request.js      # Shared request helper and ApiError (with "details")
│   │   │   ├── books.js        # Books and statistics (reads X-Total-Count)
│   │   │   └── authors.js      # Authors
│   │   ├── components/
│   │   │   ├── Filters.jsx     # Search, genre, read, author, tag, sort and order
│   │   │   ├── BookList.jsx    # Loading, error and empty states
│   │   │   ├── BookItem.jsx    # One book: author name, tags, read toggle, rating, edit, delete
│   │   │   ├── BookForm.jsx    # Add (POST) and edit (PUT) form with author select and tags
│   │   │   ├── AuthorPanel.jsx # Add and delete authors
│   │   │   ├── Pagination.jsx  # Previous / next / current page
│   │   │   ├── ErrorMessage.jsx# Error message plus the validation details
│   │   │   └── StatsPanel.jsx  # Statistics from GET /api/stats
│   │   ├── genres.js
│   │   ├── App.jsx             # State, data loading with AbortController, handlers
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   └── package.json
├── .gitignore                  # node_modules/, .env, dist/
└── README.md
```

`booksStore.js` and `validate.js` from Assignment 9 were removed in a commit of their own: their work now belongs to the Mongoose models and the routes.

## API Overview

All errors have the shape `{ "error": "message" }`. A validation failure also has `"details": [ ... ]`, one message per failing field.

### Authors

| Method and path | Behaviour | Success | Errors |
|---|---|---|---|
| `GET /api/authors` | All authors, sorted by name | `200` | – |
| `GET /api/authors/:id` | One author | `200` | `400`, `404` |
| `POST /api/authors` | Create an author | `201` + `Location` | `400`, `409` |
| `PATCH /api/authors/:id` | Change only the fields sent | `200` | `400`, `404`, `409` |
| `DELETE /api/authors/:id` | Delete an author who has no books | `204` | `400`, `404`, `409` |

### Books

| Method and path | Behaviour | Success | Errors |
|---|---|---|---|
| `GET /api/books` | List with the query options below | `200` + `X-Total-Count` | `400` |
| `GET /api/books/:id` | One book, author populated | `200` | `400`, `404` |
| `POST /api/books` | Create a book from a complete body | `201` + `Location` | `400`, `409` |
| `PUT /api/books/:id` | Replace a book with a complete body | `200` | `400`, `404`, `409` |
| `PATCH /api/books/:id` | Change only the fields sent | `200` | `400`, `404`, `409` |
| `DELETE /api/books/:id` | Delete a book | `204` | `400`, `404` |
| `GET /api/stats` | `{ total, read, unread, averageRating, byGenre }` | `200` | – |

In a book, `author` is populated as `{ "id": "...", "name": "..." }`.

### Rules

- An `id` that is **not a valid ObjectId** is a `400`; a valid `id` that matches nothing is a `404`.
- An `id` in a request body is ignored, and unknown fields are ignored (strict schemas).
- Creating or changing a book with an `author` that is not the id of an existing author is a `400`.
- Deleting an author who still has books is a `409`. MongoDB does not check this, so the route does (`Book.countDocuments`).
- `PUT` and `PATCH` use **find → change → `save()`**, so the whole book is validated by Mongoose. The rating rule works even when only `read` or only `rating` is sent. For `PUT`, optional fields that are left out go back to their defaults.
- A duplicate book (same title, ignoring upper/lower case, and same author) or a duplicate author name is a `409` that comes from the database's **unique index** (error code `11000`), not from a search before inserting.
- `translateDbError()` in `errors.js` is the one helper that turns database errors into status codes: `ValidationError` → `400` with `details`, `CastError` → `400`, `11000` → `409`. It is called from the error middleware, so every route uses it. Anything else is a real server error: it is logged and answered with `500` `{ "error": "Something went wrong" }`.
- Malformed JSON is a `400` JSON error, and any path that matches no route is a `404` `{ "error": "Not found" }`.

### Query options for `GET /api/books`

| Parameter | Meaning |
|---|---|
| `genre` | Only books of this genre |
| `read` | `true` or `false` |
| `author` | Only books of this author (an author id) |
| `tag` | Only books that have this tag |
| `q` | Case-insensitive text in the title (escaped before building the regular expression) |
| `sort` | `title`, `year`, `rating` or `createdAt` (default) |
| `order` | `asc` (default) or `desc` |
| `limit`, `page` | Page size 1–50 (default 10) and page number (default 1) |

Parameters can be combined. An invalid or repeated parameter (`?genre=fiction&genre=history`) is a `400`. The body is always an array of books; the total number of matching books (same filter, before paging) is sent in the `X-Total-Count` header. The page and the count are fetched at the same time with `Promise.all`. The server sets `exposedHeaders: ['X-Total-Count']` in the CORS options, because otherwise the browser would not let the client's JavaScript read this header.

**Where do books without a rating appear when sorting by `rating`?** MongoDB sorts `null` before every number. So with `sort=rating&order=asc` the unrated books come **first**, and with `order=desc` they come **last**. I kept this database behaviour: in the descending order, which is the useful one ("best rated first"), the unrated books are at the end, and a second sort key (`_id`) keeps the order stable between pages.