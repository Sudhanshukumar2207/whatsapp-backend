import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';

export async function seedAdmin() {
  const email = (process.env.ADMIN_EMAIL || '').toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    console.warn('ADMIN_EMAIL/ADMIN_PASSWORD missing; admin was not seeded');
    return;
  }

  const exists = await User.findOne({ email });
  if (exists) return;

  const passwordHash = await bcrypt.hash(password, 12);
  await User.create({
    name: process.env.ADMIN_NAME || 'Admin',
    email,
    passwordHash,
    role: 'admin',
  });
  console.log(`Admin created: ${email}`);
}

export function signToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), role: user.role, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}
