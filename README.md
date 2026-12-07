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

## Testing Evidence

All requests were sent with `curl.exe --include` in PowerShell against the running server (`npm start`), right after `npm run seed`. To keep the output short, the headers that are the same in every response (`X-Powered-By`, `Vary`, `Access-Control-Expose-Headers`, `Content-Length`, `Date`, `Connection`, `Keep-Alive`) are left out; every response also had `Access-Control-Allow-Origin: http://localhost:5173`. The headers that matter (`WWW-Authenticate`, `Location`, `ETag` where two answers are compared, the CORS headers of the preflight) are kept.

The tokens and ids were read into PowerShell variables once, so they did not have to be copied by hand:

```powershell
function Login($email, $password) {
  ([ordered]@{ email = $email; password = $password } | ConvertTo-Json -Compress |
    curl.exe -s -X POST http://localhost:3000/api/auth/login -H "Content-Type: application/json" --data-binary "@-" |
    ConvertFrom-Json).token
}
$alice = Login "alice@example.com" $pw          # $pw holds SEED_PASSWORD
$bob   = Login "bob@example.com"   $pw
$admin = Login "admin@example.com" $pw
$aliceId = (curl.exe -s http://localhost:3000/api/me -H "Authorization: Bearer $alice" | ConvertFrom-Json).id
$bobId   = (curl.exe -s http://localhost:3000/api/me -H "Authorization: Bearer $bob"   | ConvertFrom-Json).id
$authors = curl.exe -s http://localhost:3000/api/authors -H "Authorization: Bearer $alice" | ConvertFrom-Json
$asimov = ($authors | Where-Object name -eq "Isaac Asimov").id
$orwell = ($authors | Where-Object name -eq "George Orwell").id
$sagan  = ($authors | Where-Object name -eq "Carl Sagan").id
$dune = (curl.exe -s "http://localhost:3000/api/books?q=dune" -H "Authorization: Bearer $bob" | ConvertFrom-Json).id
```

```
aliceId=6b15a3f900a1f04d8033e9d4 bobId=6b15a3f900a1f04d8033e9d5 asimov=6b15a3f900a1f04d8033e9dd orwell=6b15a3f900a1f04d8033e9d8 sagan=6b15a3f900a1f04d8033e9db bobsDune=6b15a3f900a1f04d8033e9e3
```

### 1. Register (201, no hash in the response)

```powershell
'{"email":"carol@example.com","password":"carolpass1"}' | curl.exe -s -i -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" --data-binary "@-"
```

```
HTTP/1.1 201 Created
Content-Type: application/json; charset=utf-8

{"email":"carol@example.com","role":"user","createdAt":"2026-12-06T18:05:46.165Z","updatedAt":"2026-12-06T18:05:46.165Z","id":"6b15a3fa680af55373d1237e"}
```

The response has `id`, `email`, `role` and the timestamps, but no `passwordHash` (and no `_id` or `__v`).

### 2. Register with `"role": "admin"` in the body (201, still a normal user)

```powershell
'{"email":"dave@example.com","password":"davepass12","role":"admin"}' | curl.exe -s -i -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" --data-binary "@-"
```

```
HTTP/1.1 201 Created
Content-Type: application/json; charset=utf-8

{"email":"dave@example.com","role":"user","createdAt":"2026-12-06T18:05:46.386Z","updatedAt":"2026-12-06T18:05:46.386Z","id":"6b15a3fa680af55373d1237f"}
```

The account is created, but `role` is `user`: the route only passes `email` and `passwordHash` to `User.create`, so nobody can make themselves an admin.

### 3. Register an email that already exists, in upper case (409)

```powershell
'{"email":"CAROL@Example.com","password":"anotherpass"}' | curl.exe -s -i -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" --data-binary "@-"
```

```
HTTP/1.1 409 Conflict
Content-Type: application/json; charset=utf-8

{"error":"An account with this email already exists."}
```

The email is lowercased by the schema, so it collides with `carol@example.com` on the unique index (`E11000`), and `translateDbError()` turns that into a 409.

### 4. Register with an invalid email and a short password (400)

```powershell
'{"email":"not-an-email","password":"short"}' | curl.exe -s -i -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" --data-binary "@-"
```

```
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8

{"error":"Validation failed.","details":["email must be a valid email address.","password must be at least 8 characters long."]}
```

Both problems are reported at once, and nothing is hashed: the route checks both fields before calling bcrypt.

### 5. Log in, email in mixed case (200)

```powershell
'{"email":"Alice@Example.COM","password":"<SEED_PASSWORD>"}' | curl.exe -s -i -X POST http://localhost:3000/api/auth/login -H "Content-Type: application/json" --data-binary "@-"
```

```
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{"token":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoidXNlciIsImlhdCI6MTc5NjU4MDM0NiwiZXhwIjoxNzk2NTgzOTQ2LCJzdWIiOiI2YjE1YTNmOTAwYTFmMDRkODAzM2U5ZDQifQ.25cDCB8Q-B7C2LFjH-Gbs2nC7_IDqscFh7b1ILSViNc","user":{"email":"alice@example.com","role":"user","createdAt":"2026-12-06T18:05:45.745Z","updatedAt":"2026-12-06T18:05:45.745Z","id":"6b15a3f900a1f04d8033e9d4"}}
```

`Alice@Example.COM` finds `alice@example.com` because the login lowercases the email too. The token's middle part decodes to `{"role":"user","iat":1796580346,"exp":1796583946,"sub":"6b15a3f900a1f04d8033e9d4"}`: only `sub` and `role`, plus the times, and `exp - iat = 3600` seconds (`JWT_EXPIRES_IN=1h`). This test token expired long ago.

### 6. Log in with a wrong password (401)

```powershell
'{"email":"alice@example.com","password":"wrong-password"}' | curl.exe -s -i -X POST http://localhost:3000/api/auth/login -H "Content-Type: application/json" --data-binary "@-"
```

```
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8
ETag: W/"26-OTedR/Wkwi+zPuUf9q69rS6nVdY"

{"error":"Invalid email or password."}
```

### 7. Log in with an email that does not exist (401)

```powershell
'{"email":"nobody@example.com","password":"wrong-password"}' | curl.exe -s -i -X POST http://localhost:3000/api/auth/login -H "Content-Type: application/json" --data-binary "@-"
```

```
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8
ETag: W/"26-OTedR/Wkwi+zPuUf9q69rS6nVdY"

{"error":"Invalid email or password."}
```

Requests 6 and 7 are identical: same status, same `WWW-Authenticate` header, same body and therefore the same `ETag`. The response does not tell an attacker whether `nobody@example.com` has an account. The timing is the same too (reasoning question 5).

### 8. `GET /api/me` with a token (200)

```powershell
curl.exe -s -i "http://localhost:3000/api/me" -H "Authorization: Bearer $alice"
```

```
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{"email":"alice@example.com","role":"user","createdAt":"2026-12-06T18:05:45.745Z","updatedAt":"2026-12-06T18:05:45.745Z","id":"6b15a3f900a1f04d8033e9d4"}
```

The user comes from the database (`requireAuth` loads it by the token's `sub`), not from the token itself.

### 9. `GET /api/me` without a token (401)

```powershell
curl.exe -s -i "http://localhost:3000/api/me"
```

```
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8

{"error":"Authentication required."}
```

`GET /api/books`, `/api/authors` and `/api/stats` without a token give exactly the same answer, because `requireAuth` is applied to all four prefixes.

### 10. A tampered token (401)

The token was produced from Alice's real token: I base64url-decoded its payload, replaced `"role":"user"` with `"role":"admin"`, encoded it again and kept the original header and signature:

```powershell
$parts = $alice.Split('.')
# DecodePart / EncodePart: base64url <-> text with [Convert]::FromBase64String / ToBase64String
$forged = (DecodePart $parts[1]).Replace('"role":"user"', '"role":"admin"')
$tampered = $parts[0] + "." + (EncodePart $forged) + "." + $parts[2]
curl.exe -s -i http://localhost:3000/api/me -H "Authorization: Bearer $tampered"
```

```
original payload: {"role":"user","iat":1796580347,"exp":1796583947,"sub":"6b15a3f900a1f04d8033e9d4"}
tampered payload: {"role":"admin","iat":1796580347,"exp":1796583947,"sub":"6b15a3f900a1f04d8033e9d4"}
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8

{"error":"Authentication required."}
```

The signature was computed over the original header and payload with `JWT_SECRET`. After the change it no longer matches, so `jwt.verify` throws `JsonWebTokenError: invalid signature` and `requireAuth` answers 401. Without the secret nobody can compute a matching signature.

### 11. An expired token (401)

To avoid waiting an hour, I signed a token with the real secret (read from `server/.env`, never printed) whose `exp` lies 60 seconds in the past, using `jsonwebtoken` in the `server` folder:

```powershell
cd server
$env:EVIDENCE_SUB = $aliceId
$expired = node --env-file=.env -e "const jwt=require('jsonwebtoken');console.log(jwt.sign({role:'user'},process.env.JWT_SECRET,{algorithm:'HS256',subject:process.env.EVIDENCE_SUB,expiresIn:-60}))"
curl.exe -s -i http://localhost:3000/api/me -H "Authorization: Bearer $expired"
```

```
expired payload: {"role":"user","iat":1796580348,"exp":1796580288,"sub":"6b15a3f900a1f04d8033e9d4"}
now (seconds): 1796580348
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8

{"error":"Authentication required."}
```

The signature is valid, but `exp` (…288) is before now (…348), so `jwt.verify` throws `TokenExpiredError: jwt expired`. The same happens to every real token one hour after login. Another way to produce one is to start the server with `JWT_EXPIRES_IN=10s`, log in and wait ten seconds.

### 12a. Alice asks for Bob's book (404)

```powershell
curl.exe -s -i "http://localhost:3000/api/books/$dune" -H "Authorization: Bearer $alice"
```

```
HTTP/1.1 404 Not Found
Content-Type: application/json; charset=utf-8

{"error":"Book with id 6b15a3f900a1f04d8033e9e3 not found."}
```

### 12b. Alice asks for an id that does not exist at all (404)

```powershell
curl.exe -s -i "http://localhost:3000/api/books/0123456789abcdef01234567" -H "Authorization: Bearer $alice"
```

```
HTTP/1.1 404 Not Found
Content-Type: application/json; charset=utf-8

{"error":"Book with id 0123456789abcdef01234567 not found."}
```

### 12c. Bob asks for the same book (200)

```powershell
curl.exe -s -i "http://localhost:3000/api/books/$dune" -H "Authorization: Bearer $bob"
```

```
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{"title":"Dune","author":{"name":"Frank Herbert","id":"6b15a3f900a1f04d8033e9d9"},"owner":"6b15a3f900a1f04d8033e9d5","year":1965,"genre":"fiction","read":false,"rating":null,"tags":["sci-fi","classic"],"createdAt":"2026-12-06T18:05:45.757Z","updatedAt":"2026-12-06T18:05:45.757Z","id":"6b15a3f900a1f04d8033e9e3"}
```

The book exists (12c), but for Alice it is a 404 with the same message as an id that matches nothing (12b). The query is `Book.findOne({ _id: id, owner: req.user._id })`, so for Alice the book simply does not exist. A 403 here would confirm to Alice that the id belongs to someone.

### 13. Create a book with `owner` in the body (201, the owner is the logged-in user)

```powershell
$body = [ordered]@{ title = "Pale Blue Dot"; author = $sagan; year = 1994; genre = "science"; owner = $bobId } | ConvertTo-Json -Compress
$body | curl.exe -s -i -X POST http://localhost:3000/api/books -H "Content-Type: application/json" -H "Authorization: Bearer $alice" --data-binary "@-"
```

```
HTTP/1.1 201 Created
Location: /api/books/6b15a3fc680af55373d12381
Content-Type: application/json; charset=utf-8

{"title":"Pale Blue Dot","author":{"name":"Carl Sagan","id":"6b15a3f900a1f04d8033e9db"},"owner":"6b15a3f900a1f04d8033e9d4","year":1994,"genre":"science","read":false,"rating":null,"tags":[],"createdAt":"2026-12-06T18:05:48.825Z","updatedAt":"2026-12-06T18:05:48.825Z","id":"6b15a3fc680af55373d12381"}
```

The body said `owner = 6b15…e9d5` (Bob), but the saved book has `owner = 6b15…e9d4` (Alice, the user of the token). `owner` is not in `BOOK_FIELDS`, so `pickFields()` drops it, and the route adds `owner: req.user._id` itself. The same is true for `PUT` and `PATCH`, so the owner can never be changed.

### 14. A normal user deletes an author (403)

```powershell
curl.exe -s -i -X DELETE "http://localhost:3000/api/authors/$asimov" -H "Authorization: Bearer $alice"
```

```
HTTP/1.1 403 Forbidden
Content-Type: application/json; charset=utf-8

{"error":"You do not have permission to do this."}
```

Alice is authenticated (so not 401), but `requireRole('admin')` does not allow her role. There is no `WWW-Authenticate` header, because logging in again would not help.

### 15a. The admin deletes an author who still has books (409)

```powershell
curl.exe -s -i -X DELETE "http://localhost:3000/api/authors/$orwell" -H "Authorization: Bearer $admin"
```

```
HTTP/1.1 409 Conflict
Content-Type: application/json; charset=utf-8

{"error":"Cannot delete \"George Orwell\": the author still has 2 book(s)."}
```

### 15b. The admin deletes an author without books (204)

```powershell
curl.exe -s -i -X DELETE "http://localhost:3000/api/authors/$asimov" -H "Authorization: Bearer $admin"
```

```
HTTP/1.1 204 No Content
```

The same request as in 14, now with the admin's token: it passes `requireRole`, and the integrity check counts the books of **all** users before deleting.

### 16a. Statistics for Alice (200)

```powershell
curl.exe -s -i "http://localhost:3000/api/stats" -H "Authorization: Bearer $alice"
```

```
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{"total":6,"read":4,"unread":2,"averageRating":4.3,"byGenre":{"fantasy":3,"fiction":2,"science":1}}
```

### 16b. Statistics for Bob (200)

```powershell
curl.exe -s -i "http://localhost:3000/api/stats" -H "Authorization: Bearer $bob"
```

```
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{"total":4,"read":2,"unread":2,"averageRating":3.5,"byGenre":{"science":2,"fantasy":1,"fiction":1}}
```

The same URL gives different numbers for each user. Alice has her 5 seeded books plus Pale Blue Dot from request 13 (average of 5, 4, 4, 4 = 4.25, rounded to 4.3); Bob has his 4 (average of 4 and 3 = 3.5). Both pipelines start with `{ $match: { owner: req.user._id } }`, so the "Dune" and the second "The Hobbit" of Bob are not counted for Alice.

## Preflight with the Authorization Header

The browser sends `Authorization: Bearer …` with every API request. That header is not a "simple" header, so before each request the browser sends a preflight `OPTIONS` request **without** the token and asks whether the header is allowed:

```powershell
curl.exe -s -i -X OPTIONS http://localhost:3000/api/books -H "Origin: http://localhost:5173" -H "Access-Control-Request-Method: GET" -H "Access-Control-Request-Headers: authorization"
```

```
HTTP/1.1 204 No Content
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin, Access-Control-Request-Headers
Access-Control-Allow-Methods: GET,HEAD,PUT,PATCH,POST,DELETE
Access-Control-Allow-Headers: authorization
Access-Control-Expose-Headers: X-Total-Count
Content-Length: 0
```

The preflight to a **protected** path gets a 204 without any token, because `cors()` answers it before `requireAuth` runs. `Access-Control-Allow-Headers: authorization` tells the browser it may send the token, and only then does it send the real `GET`. In the browser's Network tab every API call appears twice: the `preflight` (204) and the real request (200).

## Looking at the Database with mongosh

```powershell
docker compose exec -T mongo mongosh readinglist --quiet --eval "db.users.findOne({ email: 'alice@example.com' })"
```

```
{
  _id: ObjectId('6b15a3f900a1f04d8033e9d4'),
  email: 'alice@example.com',
  passwordHash: '$2b$12$h.I9.XCbkVKsknAjN3TFIueZje.Q8id7BLVfKWXG2g5vCmcYW3bim',
  role: 'user',
  __v: 0,
  createdAt: ISODate('2026-12-06T18:05:45.745Z'),
  updatedAt: ISODate('2026-12-06T18:05:45.745Z')
}
```

- The database contains **no password**, only `passwordHash`. It is a bcrypt string of 60 characters: `$2b$` is the bcrypt version, `12$` is the cost (2^12 = 4096 rounds), the next 22 characters are the random **salt** and the last 31 characters are the hash itself. The salt is stored inside the hash, so `bcrypt.compare` can repeat the calculation; because every user gets a different salt, two users with the same password have different hashes (all seed accounts share `SEED_PASSWORD`, but their hashes differ).
- `passwordHash` is visible here because mongosh reads the collection directly. Through the API it is never visible: `select: false` keeps it out of queries and the `toJSON` transform removes it as well (compare with request 8).
- `email` is stored in lower case, and `role` is a plain string checked by an `enum`.

```powershell
docker compose exec -T mongo mongosh readinglist --quiet --eval "db.books.findOne({ title: 'Pale Blue Dot' })"
```

```
{
  _id: ObjectId('6b15a3fc680af55373d12381'),
  title: 'Pale Blue Dot',
  author: ObjectId('6b15a3f900a1f04d8033e9db'),
  owner: ObjectId('6b15a3f900a1f04d8033e9d4'),
  year: 1994,
  genre: 'science',
  read: false,
  rating: null,
  tags: [],
  createdAt: ISODate('2026-12-06T18:05:48.825Z'),
  updatedAt: ISODate('2026-12-06T18:05:48.825Z'),
  __v: 0
}
```

- This is the book from request 13. `owner` is an `ObjectId` reference to Alice's `_id` (`…e9d4`, the same id as in the users document above), **not** Bob's id that was sent in the body.
- `author` is a reference too; the API replaces it with `{ name, id }` using `populate`, the database only stores the id.

```powershell
docker compose exec -T mongo mongosh readinglist --quiet --eval "db.books.getIndexes()"
```

```
[
  { v: 2, key: { _id: 1 }, name: '_id_' },
  {
    v: 2,
    key: { owner: 1, title: 1, author: 1 },
    name: 'owner_1_title_1_author_1',
    unique: true,
    collation: { locale: 'en', strength: 2, ... }
  }
]
```

The unique index starts with `owner`: the same title by the same author may exist once **per user** (Alice and Bob both have "The Hobbit"), and because `owner` comes first, the index also serves every query that lists one user's books.

## Reasoning Questions

### 1. What happens if `cors` is registered after `requireAuth`?

**Experiment.** I did not change `server.js`. I made a temporary copy, moved the `app.use(cors(...))` line below the four `requireAuth` lines, ran the copy on port 3001, sent the same preflight as above and deleted the copy:

```powershell
cd server
$line = "app.use(cors({ origin: CLIENT_ORIGIN, exposedHeaders: ['X-Total-Count'] }));"
$code = (Get-Content server.js -Raw).Replace($line, "").Replace("app.use('/api/stats', requireAuth);", "app.use('/api/stats', requireAuth);`n" + $line)
Set-Content cors-experiment.js $code
$env:PORT = "3001"
$server = Start-Process node -ArgumentList "--env-file=.env", "cors-experiment.js" -PassThru -NoNewWindow
Start-Sleep -Seconds 4
curl.exe -s -i -X OPTIONS http://localhost:3001/api/books -H "Origin: http://localhost:5173" -H "Access-Control-Request-Method: GET" -H "Access-Control-Request-Headers: authorization"
Stop-Process $server.Id; Remove-Item cors-experiment.js; Remove-Item Env:PORT
```

```
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8

{"error":"Authentication required."}
```

The request logger of the experimental server printed `[2026-12-07T15:15:27.315Z] OPTIONS /api/books 401 4.6 ms`. The response has `WWW-Authenticate` but **no** `Access-Control-Allow-Origin` and no `Access-Control-Allow-Headers`, unlike the 204 in the section above.

**Explanation.** The preflight never carries the `Authorization` header (the browser asks *whether* it may send it). With `requireAuth` in front, the `OPTIONS` request is rejected with 401 before `cors()` can answer it, and that 401 has **no `Access-Control-Allow-Origin` header**. The browser treats a failed preflight as "not allowed" and never sends the real request; the page only sees `TypeError: Failed to fetch` and the console shows a CORS error, even though the token is valid. Even login breaks: the login route is registered before `cors()` in that order, so its response also has no CORS headers and the browser hides it from the page. That is why `cors()` (and `express.json()`) are registered before every authentication line.

### 2. bcrypt cost 10 vs. 14

**Experiment** (in the `server` folder, the same machine as the server):

```powershell
node -e "const b=require('bcrypt');for(const c of [10,12,14]){const s=Date.now();b.hashSync('correct horse battery',c);console.log('cost '+c+': '+(Date.now()-s)+' ms')}"
```

```
cost 10: 51 ms
cost 12: 200 ms
cost 14: 796 ms
```

**Explanation.** The cost is an exponent: the work is 2^cost rounds, so every +1 doubles the time (51 → 200 → 796 ms is about ×4 for each +2). The same factor applies to an attacker who has stolen the database and tries passwords offline: at cost 14 they can test about 16 times fewer guesses per second than at cost 10. But the server pays the same price on every login and registration, and bcrypt blocks a thread of libuv's pool, so at cost 14 a few hundred logins at once would make the API slow for everyone (and an easy target for a denial of service). Cost 12 (about 200 ms here) is the compromise: a user does not notice 0.2 s once per login, while an offline attack is still expensive. The cost is stored in the hash (`$2b$12$`), so it can be raised later; old hashes keep working and can be re-hashed at the next login.

### 3. Changing the role inside the token, and what `jwt.decode` does

**Experiment.** Request 10 changed `"role":"user"` to `"role":"admin"` in Alice's token: the API answered 401. The same tampered token in Node:

```powershell
$env:EVIDENCE_TOKEN = $tampered
node --env-file=.env -e "const jwt=require('jsonwebtoken');console.log('decode:',jwt.decode(process.env.EVIDENCE_TOKEN));try{jwt.verify(process.env.EVIDENCE_TOKEN,process.env.JWT_SECRET,{algorithms:['HS256']})}catch(e){console.log('verify:',e.name+': '+e.message)}"
```

```
decode: {
  role: 'admin',
  iat: 1796580347,
  exp: 1796583947,
  sub: '6b15a3f900a1f04d8033e9d4'
}
verify: JsonWebTokenError: invalid signature
```

**Explanation.** A JWT is only **signed, not encrypted**: anyone can read and change the payload, it is just base64url. `jwt.decode` reads it **without checking the signature**, so it happily returns `role: 'admin'`. If a server used `decode` (or `JSON.parse` of the middle part) for authorization, anyone could become admin. `jwt.verify` recomputes the HMAC-SHA256 of header and payload with `JWT_SECRET` and compares it with the signature; the changed payload gives a different value, so it throws. `requireAuth` only uses `verify`, and only with `algorithms: ['HS256']`, so a token with `"alg":"none"` and no signature is also rejected.

The client side makes the same point. In the browser I changed `user.role` to `"admin"` in localStorage: the Edit/Delete buttons of the authors appeared (the client only uses the role to decide what to *show*), but clicking Delete gave the server's 403 "You do not have permission to do this.", because `requireRole` reads the role of the user loaded from the database, not from anything the client controls.

### 4. 401, 403 or 404?

| Status | Means | Example from the evidence | Would logging in help? |
|---|---|---|---|
| **401 Unauthorized** | "I do not know who you are": no token, malformed, tampered or expired token, or the user no longer exists | requests 9, 10, 11 | Yes, so it comes with `WWW-Authenticate: Bearer`, and the client logs out and shows the login page |
| **403 Forbidden** | "I know who you are, but your role may not do this" | request 14: Alice deletes an author | No: the client stays logged in and only shows the message |
| **404 Not Found** | "This does not exist **for you**" | request 12a: Alice asks for Bob's book; 12b: an id that matches nothing | No |

For another user's book the API answers 404 and not 403 on purpose: a 403 would confirm that the id exists and belongs to somebody else, and an attacker could use that to discover ids. For authors it is a 403, because authors are shared and everybody may see them; the only thing missing is the permission to change them.

### 5. Login error messages and timing

Requests 6 and 7 show that a wrong password and an unknown email give exactly the same response (same status, header, body and `ETag`). If the messages were "User not found" and "Wrong password", anyone could find out which emails are registered (user enumeration) and then attack only those accounts or use them for phishing.

The message alone is not enough, because the **time** can also tell: without precautions an unknown email would return almost at once (no user, nothing to compare), while a known email needs a bcrypt comparison of about 200 ms. So for an unknown email the route still runs `bcrypt.compare` against `DUMMY_HASH`, a hash made with the same cost when the server starts. Measured with `Measure-Command`, 5 times each:

```
try 1: wrong password 243 ms, unknown email 267 ms
try 2: wrong password 224 ms, unknown email 215 ms
try 3: wrong password 220 ms, unknown email 224 ms
try 4: wrong password 228 ms, unknown email 212 ms
try 5: wrong password 231 ms, unknown email 213 ms
```

Both take about 210–270 ms and the differences go both ways, so they are noise and not a signal. (Registration still reveals that an email exists through the 409; that is accepted, because a user has to be told the email is taken. Rate limiting would make mass checks slow.)

### 6. Logging out and using the old token again

**Experiment.** After logging out in the client, the old token (copied before logout) still works:

```powershell
curl.exe -s -i http://localhost:3000/api/me -H "Authorization: Bearer $alice"
```

```
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{"email":"alice@example.com","role":"user", ... ,"id":"6b15a3f900a1f04d8033e9d4"}
```

**Explanation.** Logout only deletes the token from the client (`localStorage` and the request helper). The server is stateless: it does not store tokens, so it cannot "forget" one. A token stays valid until its `exp`, so a stolen token can be used for up to `JWT_EXPIRES_IN` (1 hour) even after the user logs out. Ways to limit this: short-lived access tokens with refresh tokens that the server stores and can revoke, a blocklist of token ids (`jti`) until they expire, or a `tokenVersion` field in the user that is put in the token and increased on logout or password change (`requireAuth` already loads the user, so it could compare it). Deleting the user already works today: `requireAuth` answers 401 when the user of a token no longer exists.

### 7. Where the token is stored: localStorage, XSS and httpOnly cookies

The client keeps `{ token, user }` in `localStorage` (never the password), so the session survives a reload. The risk is **XSS**: any JavaScript that runs on the page can read `localStorage` and send the token to an attacker, who can then use it from anywhere until it expires. The client reduces this risk by never inserting user text as HTML (React escapes `{title}` and similar values; there is no `dangerouslySetInnerHTML`), but one vulnerable dependency would be enough.

An **httpOnly cookie** cannot be read by JavaScript at all, so XSS cannot steal the token (it can still send requests from the page while the user is on it). In exchange, the browser sends cookies automatically, which opens the door to **CSRF**, so the cookie needs `SameSite=Lax` or `Strict`, `Secure`, and possibly a CSRF token, and CORS has to allow credentials (`credentials: true` with a fixed origin). For this assignment the Bearer header in `localStorage` is required and simpler; for a real application I would prefer an httpOnly, `Secure`, `SameSite` cookie with a short lifetime.

## Self-Study Notes

- **bcrypt and 72 bytes.** bcrypt only uses the first 72 bytes of a password and silently ignores the rest:

  ```powershell
  node -e "const b=require('bcrypt');const h=b.hashSync('a'.repeat(72)+'X',4);console.log('hash of 72 a + X matches 72 a + Y:',b.compareSync('a'.repeat(72)+'Y',h))"
  ```

  ```
  hash of 72 a + X matches 72 a + Y: true
  ```

  So two different long passwords can be "the same". The limit is in **bytes**, not characters: `ü` or `ş` take 2 bytes in UTF-8 and an emoji 4, which is why the server checks `Buffer.byteLength(password, 'utf8') <= 72` instead of `password.length`, and rejects longer passwords with a 400 instead of cutting them.
- **Dummy hash and timing.** `DUMMY_HASH` is computed once at start-up (top-level `await` in an ES module) with the same cost as real hashes, so comparing against it takes as long as a real comparison. It must use the same cost: a dummy hash with cost 4 would make unknown emails fast again. `bcrypt.compare` itself compares in constant time.
- **Generating the secret with `crypto`.** `randomBytes(48).toString('hex')` gives 48 bytes from the operating system's secure random generator (384 bits, printed as 96 hex characters). HS256 uses HMAC-SHA256, so the secret should have at least 256 bits; a word like `secret` or `mysecret123` can be found by brute force from any one token, because a token contains both the data and its signature. `Math.random()` is not suitable because it is not cryptographically secure. The server refuses to start with less than 32 characters.
- **Errors of `jwt.verify`.** It throws `JsonWebTokenError` for a malformed token, a wrong signature (`invalid signature`), a wrong algorithm (`invalid algorithm`) or `jwt malformed`; `TokenExpiredError` (a subclass, with `expiredAt`) for an expired token; and `NotBeforeError` for a token used before its `nbf`. From the evidence:

  ```
  verify: JsonWebTokenError: invalid signature
  verify: TokenExpiredError: jwt expired (expiredAt Sun Dec 06 2026 21:04:48 GMT+0300)
  ```

  `requireAuth` catches `JsonWebTokenError` (which includes the other two) and answers the same 401 for all of them, so a client cannot learn why its token failed. Any other error (for example from the database) is passed to `next(err)` and ends as a 500.
- **`WWW-Authenticate`.** RFC 9110 says a 401 response must include a `WWW-Authenticate` header that names the authentication scheme the client should use; here it is `Bearer`. A 403 does not have it, because authenticating again would not change the answer. The login 401 also sends it, because the client has to log in with correct credentials.
- **Expired tokens in the client.** When a request that carried a token gets a 401, `request.js` calls the handler that `AuthContext` registered: it removes the session from `localStorage`, `ProtectedRoute` redirects to `/login` (remembering the page) and the login page shows "Your session has expired. Please log in again." I tested it by changing the end of the token in localStorage and reloading: the three requests of the books page got 401 and the login page appeared with the message. A 401 for a request *without* a token (a wrong login) does not trigger it.
- **Refresh tokens.** Instead of one token that lives an hour, real applications often use a short access token (5–15 minutes) and a long refresh token (days) that is stored by the server (or as a hash), sent only to one endpoint and usually kept in an httpOnly cookie. When the access token expires, the client gets a new one with the refresh token; logout or a stolen device revokes the refresh token on the server. A stolen access token is then only useful for a few minutes. Refresh tokens are often rotated (a new one on every use), so reusing an old one reveals theft.
- **Bonus observation: changing the last character of a token.** My first try to tamper with a token in the browser did not work: I changed only the last letter of the signature and the token was still accepted. base64url stores 6 bits per character; the 32-byte signature needs 43 characters = 258 bits, so the last 2 bits of the last character are not used. Changing `A` to `B` changes only those bits and decodes to the same signature. Changing more characters (or the payload, as in request 10) always fails.

## Challenges

- **I committed my real seed password.** In commit `7e140d2` I accidentally wrote my real `SEED_PASSWORD` into `server/.env.example` instead of a placeholder. I noticed it a few commits later. I **rotated** the password: `server/.env` now has a new value, all seeded accounts were recreated with it, and `.env.example` was set back to `change-me` in commit `4935f64`. The old value no longer opens anything. The lesson: a secret that was pushed once is public; the fix is to change it, not to hide it.
- **The JWT secret in the wrong file.** I first pasted the generated `JWT_SECRET` into `.env.example`. `git diff` showed it before I committed, so I moved it to `.env` and kept the placeholder in the example file. Since then I run `git diff` before every `git add`.
- **404 on login after adding the route.** `POST /api/auth/login` returned the 404 fallback. The route was correct, but `npm start` has no watch mode, so the server was still running the old code. Restarting fixed it; for development `npm run dev` (`node --watch`) is better.
- **A duplicated `requireAuth`.** While pasting, I added `requireAuth` to `GET /api/authors` although the prefix line already covered it, and was confused about the order. I learned to protect whole prefixes once with `app.use(prefix, requireAuth)` and to register public routes before those lines.
- **The email check came too late.** The evidence script showed that `not-an-email` + `short` only reported the password. The email format was only checked by the Mongoose schema, after bcrypt had already spent 200 ms. I exported the pattern from `User.js` and check it in the route before hashing (commit `9336a3b`), so both errors appear together.
- **Missing files after `git mv`.** Moving `App.jsx` to `pages/BooksPage.jsx` and adding several new files in one step, I forgot two files (`LoginPage.jsx` and `UserBar.jsx`). Vite stopped with "Failed to resolve import". I learned to check with `ls` that every file exists before testing, and that one error message from Vite only names the first missing file.
- **Overwriting `index.css`.** I pasted the new CSS rules over the whole file instead of adding them at the end. `git diff --stat` showed many deletions, so I restored the file before committing. Checking `git diff --stat` before every commit caught this.
- **Wrong terminal folder.** `npm run lint` in the repository root failed with `ENOENT package.json`, and `git add src` only works inside `client`. With three terminals open (server, client, root) I now check the prompt before every command.
- **The old index after adding `owner`.** The unique index of Assignment 10 (`title_1_author_1`) still existed and would have stopped Bob from adding a book Alice already had. `syncIndexes()` in the seed script dropped it and created `owner_1_title_1_author_1`; I checked both states with `getIndexes()`.