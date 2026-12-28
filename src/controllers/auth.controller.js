import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { signToken } from '../services/auth.service.js';

export async function login(req, res) {
  const { email = '', password = '' } = req.body;
  const user = await User.findOne({ email: email.toLowerCase().trim() });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ message: 'Invalid email or password' });
  }

  res.json({
    token: signToken(user),
    user: { id: user._id, name: user.name, email: user.email, role: user.role },
  });
}

export async function me(req, res) {
  res.json({ user: req.user });
}
