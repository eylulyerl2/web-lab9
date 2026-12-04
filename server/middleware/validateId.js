import mongoose from 'mongoose';

// Used on every route with an :id. A malformed id is answered with 400 before the route runs,
// so the routes themselves only have to handle a well-formed id that matches nothing (404).
// mongoose.isObjectIdOrHexString accepts only real ObjectIds and 24-character hex strings.
export function validateId(req, res, next) {
  const { id } = req.params;
  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(400).json({ error: `"${id}" is not a valid id.` });
  }
  next();
}