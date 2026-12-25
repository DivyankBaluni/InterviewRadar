import rateLimit from 'express-rate-limit';

const json429 = (_req, res) =>
  res.status(429).json({ error: 'Too many requests. Please slow down.' });

// Public auth endpoints: 10 req/min
export const authLimiter = rateLimit({
  windowMs: 60_000,
  max: 10,
  handler: json429,
});

// Authenticated API: 60 req/min per user
export const apiLimiter = rateLimit({
  windowMs: 60_000,
  max: 60,
  keyGenerator: (req) => req.user?.id ?? req.ip,
  handler: json429,
});
