# Assignment 11 – Reading List with Users, Login and Roles

The Reading List application from Assignment 10, now with **accounts**. Users register and log in with an email and a password; the password is stored only as a **bcrypt** hash. A successful login returns a **JSON Web Token** (HS256) that the React client sends as `Authorization: Bearer <token>` with every request. Every book belongs to the user who created it, so each user sees, changes and counts only their own books. Authors are shared, but only an **admin** may change or delete one.

This assignment continues in the same repository. The last commit of Assignment 10 is tagged `assignment10-final`; the commits for Assignment 11 are the ones after that tag. The README of Assignment 10 can still be read at that tag.

## How to Install and Run

Requirements: Node.js (LTS), npm and Docker Desktop. Use three terminals: one for the server, one for the client and one for the database, seeding, Git and curl.

### 1. Database (MongoDB in Docker)

From the repository root:

```bash
docker compose up -d
```

`compose.yaml` is unchanged from Assignment 10: one `mongo:8` service, published on `127.0.0.1:27017` only (not to the network), with the named volume `mongo-data` so the data survives `docker compose down`.

### 2. Server (port 3000)

```bash
cd server
npm install
copy .env.example .env      # macOS/Linux: cp .env.example .env
```

Then open `server/.env` and replace every `change-me`:

1. **`JWT_SECRET`**: generate a random secret and paste it in:

   ```bash
   node --input-type=module -e "import { randomBytes } from 'node:crypto'; console.log(randomBytes(48).toString('hex'))"
   ```

   This prints 96 hexadecimal characters (48 random bytes). The secret is never committed and never shared.
2. **`SEED_PASSWORD`**: the password of every account that `npm run seed` creates.
3. **`ADMIN_EMAIL`** and **`ADMIN_PASSWORD`**: the administrator that `npm run seed-admin` creates.

Then:

```bash
npm run seed
npm run dev
```

| Script | Command | Meaning |
|---|---|---|
| `npm start` | `node --env-file=.env server.js` | Runs the API |
| `npm run dev` | `node --watch --env-file=.env server.js` | Same, restarts on every change |
| `npm run seed` | `node --env-file=.env seed.js` | Empties books, authors and users, then inserts 3 users, 7 authors and 9 books |
| `npm run seed-admin` | `node --env-file=.env seed-admin.js` | Creates the administrator from `ADMIN_EMAIL`, or makes the existing account an admin and resets its password |

Environment variables (`server/.env`, documented with placeholders in `server/.env.example`):

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | Port the API listens on |
| `CLIENT_ORIGIN` | `http://localhost:5173` | The only origin allowed by CORS |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/readinglist` | MongoDB connection string |
| `JWT_SECRET` | *none, required* | Secret for signing and verifying tokens, at least 32 characters |
| `JWT_EXPIRES_IN` | `1h` | Lifetime of a token: a number of seconds or a span such as `15m`, `1h`, `10s` |
| `SEED_PASSWORD` | *none, required by `npm run seed`* | Password of every seeded account, at least 8 characters |
| `ADMIN_EMAIL` | *none, required by `npm run seed-admin`* | Email of the administrator |
| `ADMIN_PASSWORD` | *none, required by `npm run seed-admin`* | Password of the administrator, 8 characters to 72 bytes |

There is no fallback secret. If `JWT_SECRET` is missing or shorter than 32 characters, the server prints a message and exits with code 1 **before it connects or listens**:

```
JWT_SECRET is missing or shorter than 32 characters.
Set a long random value in server/.env (see server/.env.example).
```

The two seed scripts check their variables in the same way before they touch the database. For example, `npm run seed` without `SEED_PASSWORD`:

```
SEED_PASSWORD is missing or shorter than 8 characters. Set it in server/.env.
```

After connecting, the server calls `init()` on the three models, so the unique indexes (`users.email`, `authors.name` and the per-owner book index) exist before the first request. Then it listens.

### 3. Client (port 5173)

```bash
cd client
npm install
copy .env.example .env      # macOS/Linux: cp .env.example .env
npm run dev
```

Then open <http://localhost:5173>. Without a session the client opens the login page.

| Variable | Example | Meaning |
|---|---|---|
| `VITE_API_URL` | `http://localhost:3000` | Base URL of the API, read with `import.meta.env.VITE_API_URL` |

No `.env` file is committed (`.env` is listed in `.gitignore`); the `.env.example` files contain only placeholders.

### Seed data

`npm run seed` deletes all books, authors and users and then inserts:

| Account | Role | Books |
|---|---|---|
| `alice@example.com` | `user` | 5 (The Hobbit, The Fellowship of the Ring, A Wizard of Earthsea, 1984, Animal Farm) |
| `bob@example.com` | `user` | 4 (Dune, Cosmos, A Brief History of Time, The Hobbit) |
| `admin@example.com` | `admin` | none |

All three accounts use the password from `SEED_PASSWORD`; each gets its own bcrypt hash (with its own salt). The script also runs `syncIndexes()`, which removed the old `title_1_author_1` index of Assignment 10 and created the new `owner_1_title_1_author_1` index. Both Alice and Bob own a book called "The Hobbit", which shows that a title only has to be unique **per owner**. Isaac Asimov has no books, so an admin can delete him; George Orwell has books, so deleting him is a `409`.

Administrators are created only by these scripts. There is no API route that creates an admin or changes a role.

## File Organization

```
/assignment11 (same repository as Assignments 9 and 10)
├── compose.yaml                  # MongoDB service: mongo:8, local port only, named volume
├── server/
│   ├── middleware/
│   │   ├── requestLogger.js      # Logs method, URL, status and duration when the response finishes
│   │   ├── validateId.js         # 400 for an :id that is not a valid ObjectId
│   │   └── auth.js               # requireAuth (401) and requireRole(...roles) (403)
│   ├── models/
│   │   ├── User.js               # email (unique, lowercase), passwordHash (select: false), role
│   │   ├── Book.js               # Book schema with owner; unique index { owner, title, author }
│   │   ├── Author.js             # Author schema: name (unique), born
│   │   └── toJSON.js             # Shared toJSON transform: _id -> id, removes __v and passwordHash
│   ├── server.js                 # Express app: middleware order, auth routes, protected routes
│   ├── errors.js                 # translateDbError(): ValidationError/CastError -> 400, 11000 -> 409
│   ├── seed.js                   # npm run seed: users, authors and books
│   ├── seed-admin.js             # npm run seed-admin: the administrator from ADMIN_EMAIL/ADMIN_PASSWORD
│   ├── .env.example              # Placeholders only
│   └── package.json              # "type": "module"; bcrypt, jsonwebtoken, cors, express, mongoose
├── client/
│   ├── src/
│   │   ├── api/
│   │   │   ├── request.js        # Adds the Bearer header; calls the unauthorized handler on a 401
│   │   │   ├── auth.js           # login, register, getMe
│   │   │   ├── books.js          # Books and statistics
│   │   │   └── authors.js        # Authors (update and delete are admin-only)
│   │   ├── pages/
│   │   │   ├── LoginPage.jsx     # Log in / create an account, server errors, disabled while sending
│   │   │   ├── BooksPage.jsx     # The reading list of the signed-in user
│   │   │   └── AccountPage.jsx   # GET /api/me: the account as the server sees it
│   │   ├── components/
│   │   │   ├── UserBar.jsx       # Links, email and role of the signed-in user, Log out
│   │   │   ├── AuthorPanel.jsx   # Add authors; Edit/Delete only for admins
│   │   │   ├── BookForm.jsx, BookItem.jsx, BookList.jsx, Filters.jsx,
│   │   │   ├── Pagination.jsx, StatsPanel.jsx, ErrorMessage.jsx
│   │   ├── AuthContext.jsx       # AuthProvider: session in localStorage (token and user only)
│   │   ├── useAuth.js            # AuthContext object and the useAuth() hook
│   │   ├── ProtectedRoute.jsx    # Redirects to /login and remembers the page that was asked for
│   │   ├── App.jsx               # Routes: /login, /books, /account
│   │   ├── main.jsx              # <AuthProvider><App /></AuthProvider>
│   │   └── genres.js, index.css
│   ├── .env.example
│   └── package.json              # react, react-dom, react-router
├── .gitignore                    # node_modules/, .env, dist/
└── README.md
```

## Middleware Order

Express runs middleware in the order of the `app.use` / `app.get` lines, so the order is part of the security design. In `server.js`:

| # | Middleware | Applies to | Why it is at this position |
|---|---|---|---|
| 1 | `requestLogger` | every request | First, so it also measures and logs requests that are rejected later (401, 403, 404, 400). It logs on `finish` and never logs the body or the `Authorization` header, so passwords and tokens stay out of the logs. |
| 2 | `cors({ origin: CLIENT_ORIGIN, exposedHeaders: ['X-Total-Count'] })` | every request | Before `requireAuth`, because the browser's preflight `OPTIONS` request never carries the `Authorization` header. If authentication came first, the preflight would get a 401 without CORS headers and the browser would block the real request. |
| 3 | `express.json()` | every request | Before the routes, so `req.body` is parsed for register, login and the book/author routes. Malformed JSON is turned into a 400 by the error handler. |
| 4 | `POST /api/auth/register`, `POST /api/auth/login` | public | Registered **before** the `requireAuth` lines, so they can be reached without a token (you cannot have a token before you log in). |
| 5 | `app.use('/api/me' \| '/api/books' \| '/api/authors' \| '/api/stats', requireAuth)` | these path prefixes | One line per prefix instead of repeating `requireAuth` in every route, so a new route under these prefixes cannot be forgotten. It sets `req.user` (loaded from the database) or answers 401. |
| 6 | `requireRole('admin')` | `PATCH` and `DELETE /api/authors/:id` | After `requireAuth` (it needs `req.user`) and before `validateId`, so a normal user gets 403 for any id and learns nothing about which ids exist. |
| 7 | `validateId` | routes with `:id` | Before the handler, so a malformed id is a 400 and never reaches a query. |
| 8 | route handlers | | Every book query contains `owner: req.user._id`. |
| 9 | 404 fallback | anything that matched no route | After all routes. |
| 10 | error handler `(err, req, res, next)` | errors from any route | Last, with four parameters. Turns malformed JSON into 400, database errors into 400/409 with `translateDbError()`, and everything else into a logged 500 `{ "error": "Something went wrong" }`. |

## API Overview

All errors have the shape `{ "error": "message" }`; a validation failure also has `"details": [ ... ]`.

### Authentication (public)

| Method and path | Body | Success | Errors |
|---|---|---|---|
| `POST /api/auth/register` | `{ email, password }` | `201` + the new user (`id`, `email`, `role`, timestamps; never a hash) | `400` invalid email or password, `409` email already used |
| `POST /api/auth/login` | `{ email, password }` | `200` `{ token, user }` | `400` missing or non-string fields, `401` invalid email or password |
| `GET /api/me` | – | `200` the user of the token | `401` |

### Who may do what

| Resource | Not logged in | `user` | `admin` |
|---|---|---|---|
| Register, log in | ✓ | ✓ | ✓ |
| `GET /api/me` | 401 | ✓ | ✓ |
| Own books (`GET`, `POST`, `PUT`, `PATCH`, `DELETE /api/books`) | 401 | ✓ only their own | ✓ only their own |
| Another user's book | 401 | 404 | 404 |
| `GET /api/stats` | 401 | ✓ own books only | ✓ own books only |
| List, read and add authors | 401 | ✓ | ✓ |
| Change or delete an author | 401 | 403 | ✓ (409 while the author has books) |

### Rules

- **Passwords**: 8 characters to 72 bytes (bcrypt only uses the first 72 bytes, so a longer password is rejected instead of being silently cut). They are hashed with bcrypt cost 12. `passwordHash` has `select: false` and the shared `toJSON` transform removes it as well, so it is never part of a response.
- **Emails** are trimmed and stored in lowercase, so `Alice@Example.com` and `alice@example.com` are the same account, both for the unique index and for login.
- **Duplicate emails** are a `409` from the unique index (`E11000`), not from a search before inserting.
- **`role` in a register body is ignored**: the route only reads `email` and `password`, so every new account is a `user`.
- **Login** answers the same `401` `{ "error": "Invalid email or password." }` with `WWW-Authenticate: Bearer` for an unknown email and for a wrong password. For an unknown email it still runs `bcrypt.compare` against a dummy hash, so both cases take about the same time.
- **Tokens** are signed with HS256. The payload holds only `sub` (the user id) and `role`, plus `iat` and `exp`. They are verified with `algorithms: ['HS256']`, so a token with `alg: none` or another algorithm is rejected.
- **`requireAuth`** answers `401` `{ "error": "Authentication required." }` with `WWW-Authenticate: Bearer` for a missing, malformed, tampered or expired token and for a token whose user no longer exists. A database error while loading the user is passed on and ends as a `500`, not as a 401.
- **Ownership**: the owner of a new book is always `req.user._id`; an `owner` in the body is ignored and can never be changed. Every book query includes the owner, so another user's book is a `404` that looks exactly like a book that does not exist.
- **Statistics** start their aggregation pipelines with `{ $match: { owner: req.user._id } }`.
- **Deleting an author** counts the books of **all** users, because books of other users still reference that author.