export function notFound(req, res) {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

export function errorHandler(err, req, res, next) {
  console.error(err);
  if (res.headersSent) return next(err);

  const status = err.status || err.response?.status || 500;
  const metaMessage = err.response?.data?.error?.message;
  res.status(status).json({
    message: metaMessage || err.message || 'Internal server error',
    details: process.env.NODE_ENV === 'development' ? err.response?.data || err.stack : undefined,
  });
}
