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

## Testing Evidence

All requests were sent with `curl.exe --include` in PowerShell against the running server (`npm start`, after `npm run seed`). Before the requests, the ids were read into PowerShell variables, so they did not have to be copied by hand:

```powershell
$authors = curl.exe -s http://localhost:3000/api/authors | ConvertFrom-Json
$asimov  = ($authors | Where-Object name -eq "Isaac Asimov").id
$orwell  = ($authors | Where-Object name -eq "George Orwell").id
$herbert = ($authors | Where-Object name -eq "Frank Herbert").id
$books = curl.exe -s "http://localhost:3000/api/books?limit=50" | ConvertFrom-Json
$dune = ($books | Where-Object title -eq "Dune").id
"asimov=$asimov orwell=$orwell herbert=$herbert dune=$dune"
```

```
asimov=6b0d6d0d0143e3f44b9da651 orwell=6b0d6d0d0143e3f44b9da64c herbert=6b0d6d0d0143e3f44b9da64d dune=6b0d6d0d0143e3f44b9da657
```

Before requests 13 and 14: `$foundation = (curl.exe -s "http://localhost:3000/api/books?q=foundation" | ConvertFrom-Json).id` gave `6b0d6d6694951b8af58c3c45` (the id from the `Location` header of request 4).

### 1. `GET /api/stats` – before a change (200)

```
> curl.exe --include http://localhost:3000/api/stats
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count
Content-Type: application/json; charset=utf-8
Content-Length: 99
ETag: W/"63-K39LvhivnIxP8GPg/iDElHidxPM"
Date: Mon, 30 Nov 2026 12:34:24 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"total":8,"read":5,"unread":3,"averageRating":4.2,"byGenre":{"fantasy":3,"fiction":3,"science":2}}
```

### 2. List with three query parameters and `X-Total-Count` (200)

`genre=fiction`, sorted by `year` descending, page size 2. The body has **2** books, but `X-Total-Count: 3` is the number of all fiction books (same filter, before paging).

```
> curl.exe --include "http://localhost:3000/api/books?genre=fiction&sort=year&order=desc&limit=2"
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count
X-Total-Count: 3
Content-Type: application/json; charset=utf-8
Content-Length: 566
ETag: W/"236-zY0H5bX/qhtnEkrBGI/GFetX12k"
Date: Mon, 30 Nov 2026 12:34:32 GMT
Connection: keep-alive
Keep-Alive: timeout=5

[{"title":"Dune","author":{"name":"Frank Herbert","id":"6b0d6d0d0143e3f44b9da64d"},"year":1965,"genre":"fiction","read":false,"rating":null,"tags":["sci-fi","classic"],"createdAt":"2026-11-30T12:33:17.426Z","updatedAt":"2026-11-30T12:33:17.426Z","id":"6b0d6d0d0143e3f44b9da657"},{"title":"1984","author":{"name":"George Orwell","id":"6b0d6d0d0143e3f44b9da64c"},"year":1949,"genre":"fiction","read":true,"rating":4,"tags":["dystopia","classic","politics"],"createdAt":"2026-11-30T12:33:17.425Z","updatedAt":"2026-11-30T12:33:17.425Z","id":"6b0d6d0d0143e3f44b9da655"}]
```

### 3. One book with the populated author (200)

In the database `author` is only an ObjectId; `populate` replaces it with `{ name, id }`.

```
> curl.exe --include "http://localhost:3000/api/books/$dune"
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count
Content-Type: application/json; charset=utf-8
Content-Length: 277
ETag: W/"115-lB3X/J3vpDHF5YAz5V2r8SeDvbo"
Date: Mon, 30 Nov 2026 12:34:40 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"title":"Dune","author":{"name":"Frank Herbert","id":"6b0d6d0d0143e3f44b9da64d"},"year":1965,"genre":"fiction","read":false,"rating":null,"tags":["sci-fi","classic"],"createdAt":"2026-11-30T12:33:17.426Z","updatedAt":"2026-11-30T12:33:17.426Z","id":"6b0d6d0d0143e3f44b9da657"}
```

### 4. Create a book (201 with `Location`)

The body is built with `ConvertTo-Json` so the author id can come from a PowerShell variable. The tags `sci-fi` and `classic` are stored as an embedded array.

```
> [ordered]@{ title = "Foundation"; author = $asimov; year = 1951; genre = "fiction"; tags = @("sci-fi", "classic") } | ConvertTo-Json -Compress | curl.exe --include -X POST http://localhost:3000/api/books -H "Content-Type: application/json" --data-binary "@-"
HTTP/1.1 201 Created
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count
Location: /api/books/6b0d6d6694951b8af58c3c45
Content-Type: application/json; charset=utf-8
Content-Length: 282
ETag: W/"11a-gzI2TzK0kZE5q80MJ1+wASipp/8"
Date: Mon, 30 Nov 2026 12:34:46 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"title":"Foundation","author":{"name":"Isaac Asimov","id":"6b0d6d0d0143e3f44b9da651"},"year":1951,"genre":"fiction","read":false,"rating":null,"tags":["sci-fi","classic"],"createdAt":"2026-11-30T12:34:46.817Z","updatedAt":"2026-11-30T12:34:46.817Z","id":"6b0d6d6694951b8af58c3c45"}
```

### 5. `GET /api/stats` – after the change (200)

`total` went from 8 to 9, `unread` from 3 to 4 and `fiction` from 3 to 4. The values are computed by MongoDB on every request.

```
> curl.exe --include http://localhost:3000/api/stats
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count
Content-Type: application/json; charset=utf-8
Content-Length: 99
ETag: W/"63-+9/HsuBpYY0harB1iVbD1xrRVhc"
Date: Mon, 30 Nov 2026 12:34:52 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"total":9,"read":5,"unread":4,"averageRating":4.2,"byGenre":{"fiction":4,"fantasy":3,"science":2}}
```

### 6. Invalid body (400 with `details`)

One message per failing field, all coming from the Mongoose schema.

```
> [ordered]@{ title = ""; author = $asimov; year = 3000; genre = "poetry"; tags = @("a", "b", "c", "d", "e", "f") } | ConvertTo-Json -Compress | curl.exe --include -X POST http://localhost:3000/api/books -H "Content-Type: application/json" --data-binary "@-"
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count
Content-Type: application/json; charset=utf-8
Content-Length: 226
ETag: W/"e2-BqeMA0881JSQS3ZPf9w5qTSZmUE"
Date: Mon, 30 Nov 2026 12:35:00 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Validation failed.","details":["title is required.","year must be an integer between 1000 and 2026.","genre must be one of: fiction, non-fiction, science, history, fantasy, other.","a book can have at most 5 tags."]}
```

### 7. A rating for a book that is not read (400)

Only `rating` is sent. The route uses find → change → `save()`, so the whole book is validated and the rating validator sees `read: false`.

```
> '{"rating":5}' | curl.exe --include -X PATCH "http://localhost:3000/api/books/$dune" -H "Content-Type: application/json" --data-binary "@-"
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count
Content-Type: application/json; charset=utf-8
Content-Length: 86
ETag: W/"56-0xVEDRytSJJW5srn0Jy3eQRrkBo"
Date: Mon, 30 Nov 2026 12:35:05 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Validation failed.","details":["rating is only allowed when read is true."]}
```

### 8. Malformed id (400)

`abc` is not a valid ObjectId, so the route answers `400` without asking the database.

```
> curl.exe --include http://localhost:3000/api/books/abc
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count
Content-Type: application/json; charset=utf-8
Content-Length: 43
ETag: W/"2b-rN5iyIOmJHNyE70h9n6g3V22J90"
Date: Mon, 30 Nov 2026 12:36:10 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"\"abc\" is not a valid book id."}
```

### 9. Well-formed id that does not exist (404)

`000000000000000000000000` is a valid ObjectId, but no book has it.

```
> curl.exe --include http://localhost:3000/api/books/000000000000000000000000
HTTP/1.1 404 Not Found
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count
Content-Type: application/json; charset=utf-8
Content-Length: 60
ETag: W/"3c-lTZeydctDqMO4FSj2mLutq9FqPk"
Date: Mon, 30 Nov 2026 12:36:16 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Book with id 000000000000000000000000 not found."}
```

### 10. A book with an author id that does not exist (400)

```
> '{"title":"Ghost Book","author":"000000000000000000000000","year":2000}' | curl.exe --include -X POST http://localhost:3000/api/books -H "Content-Type: application/json" --data-binary "@-"
HTTP/1.1 400 Bad Request
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count
Content-Type: application/json; charset=utf-8
Content-Length: 56
ETag: W/"38-5/boPuI/4z5L+y/8HyUw5vAQ2kM"
Date: Mon, 30 Nov 2026 12:36:22 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"author must be the id of an existing author."}
```

### 11. Duplicate book (409)

Same author as the seeded *Dune*, title written in lower case. The `409` comes from the unique index (error `11000`), whose collation ignores upper/lower case.

```
> [ordered]@{ title = "dune"; author = $herbert; year = 1965 } | ConvertTo-Json -Compress | curl.exe --include -X POST http://localhost:3000/api/books -H "Content-Type: application/json" --data-binary "@-"
HTTP/1.1 409 Conflict
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count
Content-Type: application/json; charset=utf-8
Content-Length: 61
ETag: W/"3d-GBnKybuWIP+OinY/nj2iyiSjGGI"
Date: Mon, 30 Nov 2026 12:36:28 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"A book with this title and author already exists."}
```

### 12. Deleting an author who still has books (409)

MongoDB would happily delete George Orwell and leave two books pointing to nothing, so the route checks it.

```
> curl.exe --include -X DELETE "http://localhost:3000/api/authors/$orwell"
HTTP/1.1 409 Conflict
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count
Content-Type: application/json; charset=utf-8
Content-Length: 76
ETag: W/"4c-cvepOL6kxcersKdNgj0sGuWLFvQ"
Date: Mon, 30 Nov 2026 12:36:34 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Cannot delete \"George Orwell\": the author still has 2 book(s)."}
```

### 13. Delete a book (204, no body)

The book created in request 4 is deleted. There is no `Content-Type` and no body.

```
> curl.exe --include -X DELETE "http://localhost:3000/api/books/$foundation"
HTTP/1.1 204 No Content
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count
Date: Mon, 30 Nov 2026 12:36:39 GMT
Connection: keep-alive
Keep-Alive: timeout=5
```

### 14. The same delete repeated (404)

```
> curl.exe --include -X DELETE "http://localhost:3000/api/books/$foundation"
HTTP/1.1 404 Not Found
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count
Content-Type: application/json; charset=utf-8
Content-Length: 60
ETag: W/"3c-Fj64wkjjwxZRJEmm+QIh9ftrQ6s"
Date: Mon, 30 Nov 2026 12:36:59 GMT
Connection: keep-alive
Keep-Alive: timeout=5

{"error":"Book with id 6b0d6d6694951b8af58c3c45 not found."}
```

## MongoDB Evidence (`mongosh` inside the container)

### `db.books.findOne()`

```
> docker compose exec mongo mongosh readinglist --quiet --eval "db.books.findOne()"
{
  _id: ObjectId('6b0d6d0d0143e3f44b9da652'),
  title: 'The Hobbit',
  author: ObjectId('6b0d6d0d0143e3f44b9da64b'),
  year: 1937,
  genre: 'fantasy',
  read: true,
  rating: 5,
  tags: [ 'classic', 'adventure' ],
  __v: 0,
  createdAt: ISODate('2026-11-30T12:33:17.423Z'),
  updatedAt: ISODate('2026-11-30T12:33:17.423Z')
}
```

A book stores its author **only as an ObjectId** (`author: ObjectId('...64b')`), which is the `_id` of J.R.R. Tolkien below: this is a **reference**. The tags are stored **inside** the book document as an array: this is **embedding**. The document still has `_id` and `__v`; the API hides them only when it turns the document into JSON (`toJSON` transform). `createdAt` and `updatedAt` are added by `timestamps: true`.

### `db.authors.findOne()`

```
> docker compose exec mongo mongosh readinglist --quiet --eval "db.authors.findOne()"
{
  _id: ObjectId('6b0d6d0d0143e3f44b9da64b'),
  name: 'J.R.R. Tolkien',
  born: 1892,
  __v: 0,
  createdAt: ISODate('2026-11-30T12:33:17.397Z'),
  updatedAt: ISODate('2026-11-30T12:33:17.397Z')
}
```

The author document does not know anything about its books. That is why the API has to check with `Book.countDocuments({ author })` before deleting an author.

### `db.books.getIndexes()`

```
> docker compose exec mongo mongosh readinglist --quiet --eval "db.books.getIndexes()"
[
  { v: 2, key: { _id: 1 }, name: '_id_' },
  {
    v: 2,
    key: { title: 1, author: 1 },
    name: 'title_1_author_1',
    unique: true,
    collation: {
      locale: 'en',
      caseLevel: false,
      caseFirst: 'off',
      strength: 2,
      numericOrdering: false,
      alternate: 'non-ignorable',
      maxVariable: 'punct',
      normalization: false,
      backwards: false,
      version: '57.1'
    }
  }
]
```

Besides the automatic `_id_` index, there is my index `title_1_author_1`: a compound index on title and author with `unique: true`. Its collation has `strength: 2`, which compares letters without upper/lower case, so "Dune" and "dune" by the same author count as the same book (request 11). Mongoose created it from `bookSchema.index(...)` when `Book.init()` ran.

## Reasoning Questions

### 1. Persistence

**Experiment:** I started with 8 books (`db.books.countDocuments()` → `8`). After restarting the server, `GET /api/stats` still answered `"total":8`. After `docker compose down` and `docker compose up -d` the count was still `8`. After `docker compose down -v` and `docker compose up -d` (no seed) it was `0`, and the server answered `{"total":0,"read":0,"unread":0,"averageRating":null,"byGenre":{}}`.

```
> docker compose down
 ✔ Container readinglist-mongo Removed
 ✔ Network assignment9_default Removed
> docker compose up -d
> docker compose exec mongo mongosh readinglist --quiet --eval "db.books.countDocuments()"
8
> docker compose down -v
 ✔ Container readinglist-mongo   Removed
 ✔ Network assignment9_default   Removed
 ✔ Volume assignment9_mongo-data Removed
> docker compose up -d
 ✔ Volume assignment9_mongo-data Created
> docker compose exec mongo mongosh readinglist --quiet --eval "db.books.countDocuments()"
0
```

Restarting the server changes nothing, because the data no longer lives in the Node process but in MongoDB. `docker compose down` only removes the container; the files stay in the **named volume** `mongo-data`, which `compose.yaml` mounts at `/data/db` (`volumes: - mongo-data:/data/db`), so the new container finds them again. `down -v` also removes that volume, so `up -d` creates a new, empty one.

### 2. `unique`

**Experiment:** in a scratch script I created "Experiment Book" and then "experiment book" for the same author. The second `Book.create()` failed with:

```
second create failed -> name: MongoServerError | code: 11000
message: E11000 duplicate key error collection: readinglist.books index: title_1_author_1 collation: { locale: "en", ... strength: 2, ... } dup key: { title: "CollationKey(0x3157...)", author: ObjectId('6b0d9b17c5e7a8f3e6ccfcc5') }
```

The error is a `MongoServerError` with code `11000`, not a Mongoose `ValidationError`. `unique: true` is not a validator: Mongoose only uses it to **create a unique index**, and it is MongoDB that refuses the second insert when it writes the document. This is also safer than checking first, because two requests at the same time cannot both pass. My `translateDbError()` helper recognises `err.code === 11000` and answers `409` with a message chosen from `err.keyPattern` (title → book, name → author).

### 3. Update validators

**Experiment:** in the same scratch script I used `findByIdAndUpdate` directly:

```
a) year 3000, no options              -> saved, year is now 3000
b) year 3001, runValidators: true      -> ValidationError - Validation failed: year: year must be an integer between 1000 and 2026.
c) rating 5 on an UNREAD book, no options -> saved: read = false , rating = 5
d) rating 5 on a READ book, runValidators -> ValidationError - Validation failed: rating: rating is only allowed when read is true.
```

Without options, `findByIdAndUpdate` runs **no validators at all**, so an impossible year and a rating on an unread book were saved. With `runValidators: true` the simple rule on `year` worked, but the rating rule broke the other way: it rejected a correct change on *1984*, which **is** read. In an update validator `this` is the query, not the document, so `this.read` is unknown, and only the fields in the update are checked. With find → change → `save()`, Mongoose validates the whole document with `this` being the document, so rules that compare two fields work, whether `read`, `rating` or both are sent.

### 4. Not found vs. invalid

A malformed id such as `abc` can never be an ObjectId, so the request itself is wrong; a well-formed id such as `000000000000000000000000` is a correct request for a book that just does not exist. Mongoose shows the same difference (from my scratch script):

```
findById('abc')                      -> CastError - Cast to ObjectId failed for value "abc" (type string) at path "_id" for model "Book"
findById('000000000000000000000000') -> null
```

My API checks the id with `mongoose.isObjectIdOrHexString()` before the query and answers `400` (`"abc" is not a valid book id.`), and answers `404` when the query returns `null` (requests 8 and 9 in the testing evidence). If a `CastError` still reached the error middleware, `translateDbError()` would also turn it into a `400`.

### 5. Embedding vs. referencing

Tags are small strings that belong only to their book, have no data or identity of their own and are always shown together with the book, so embedding them means one read and no extra query. An author is a thing of its own: many books share one author, it has its own fields (`born`) and its own routes, and if its name changes it must change for every book, so the book stores only a reference (the ObjectId) and `populate` fetches the name. I would choose differently for tags if they got their own data, for example a description or colour, a page per tag, or "rename this tag everywhere": then a separate `tags` collection with references would avoid updating every book.

### 6. Integrity and `populate`

**Experiment:** I commented out the `Book.countDocuments` check in `DELETE /api/authors/:id` and turned on `mongoose.set('debug', true)`. Deleting George Orwell now answered `204`, and his book *1984* came back with `"author":null`:

```
> curl.exe --include -X DELETE "http://localhost:3000/api/authors/$orwell"
HTTP/1.1 204 No Content
> curl.exe --include "http://localhost:3000/api/books/$nineteen"
HTTP/1.1 200 OK
{"title":"1984","author":null,"year":1949,"genre":"fiction","read":true,"rating":4,...}
```

MongoDB has no foreign keys, so it deleted the author and left two books pointing to an id that no longer exists; `populate` finds nothing for that id and puts `null`. The debug log shows what `populate` does for a list of books:

```
GET /api/books?limit=10
Mongoose: books.find({}, { collation: { locale: 'en' }, sort: { createdAt: 1, _id: 1 }, skip: 0, limit: 10})
Mongoose: books.countDocuments({}, {})
Mongoose: authors.find({ _id: { '$in': [ ObjectId("...e602"), ObjectId("...e605"), ObjectId("...e603"), ObjectId("...e604"), ObjectId("...e606"), ObjectId("...e607") ] }}, { projection: { name: 1 } })
```

`populate` does **not** send one query per book. After the books are loaded, it collects their author ids (8 books, but only 6 different authors) and loads all of them with **one** extra `$in` query. So a list of ten books costs two queries (plus the count). The deleted author's id (`...e603`) is still in the list, because the books still point to it. After the experiment I restored `server.js` with `git checkout -- server.js` and ran `npm run seed`.

### 7. Secrets and configuration

The connection string is read only from `process.env.MONGODB_URI` in `server/server.js` and `server/seed.js`; the real value is in `server/.env`, which is **not committed** (it is in `.gitignore`). `server/.env.example` is committed and only shows the variable names with harmless local values, and the default in the code (`mongodb://127.0.0.1:27017/readinglist`) has no password. `compose.yaml` contains no secret either. A classmate or a hosted database (for example MongoDB Atlas) only writes a different `MONGODB_URI` into their own `.env` (or into the host's environment settings), and the same code connects to it without any change; `PORT` and `CLIENT_ORIGIN` work the same way.