import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';

const app = express();
app.use(express.json());
app.use(cookieParser());

const jwtSecret = process.env.JWT_SECRET || 'dev-secret-change-in-production';
console.log('Server JWT_SECRET:', jwtSecret);

app.get('/api/health', (req, res) => {
  res.json({ ok: true, secret: jwtSecret });
});

app.listen(3003, () => {
  console.log('Server running on 3003');
});
