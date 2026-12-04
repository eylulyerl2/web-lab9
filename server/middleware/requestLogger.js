// Logs one line per request when the response has finished: method, URL, status code and duration.
// It never logs the request body or the Authorization header, so no password or token ends up in the log.
export function requestLogger(req, res, next) {
  const start = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    console.log(
      `[${new Date().toISOString()}] ${req.method} ${req.originalUrl} ${res.statusCode} ${durationMs.toFixed(1)} ms`
    );
  });

  next();
}