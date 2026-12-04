// Turns a database error into an HTTP status and a JSON body.
// Returns null for every other error, so it can be handled as a real server error.
export function translateDbError(err) {
  if (err.name === 'ValidationError') {
    return {
      status: 400,
      body: {
        error: 'Validation failed.',
        details: Object.values(err.errors).map((fieldError) =>
          fieldError.name === 'CastError'
            ? `${fieldError.path} has an invalid value.`
            : fieldError.message
        ),
      },
    };
  }

  if (err.name === 'CastError') {
    const field = err.path === '_id' ? 'id' : err.path;
    return {
      status: 400,
      body: { error: `"${err.value}" is not a valid ${field}.` },
    };
  }

  if (err.code === 11000) {
    const fields = Object.keys(err.keyPattern ?? {});
    let message = 'A record with these values already exists.';
    if (fields.includes('title')) message = 'A book with this title and author already exists.';
    else if (fields.includes('name')) message = 'An author with this name already exists.';
    else if (fields.includes('email')) message = 'An account with this email already exists.';
    return { status: 409, body: { error: message } };
  }

  return null;
}