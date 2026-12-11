import type { User } from '../lib/api';

// Reference users from API-SPECIFICATION §4.1.
export const priya: User = {
  id: '3f2b8c1e-6a4d-4e8b-9c21-7d5e0a9b1c34',
  name: 'Priya Sharma',
  email: 'priya.sharma@example.com',
  role: 'USER',
};

export const admin: User = {
  id: 'a1c9e7d2-0b3f-4c6a-8e15-2f7d9b4c6e81',
  name: 'Site Admin',
  email: 'admin@example.com',
  role: 'ADMIN',
};

export const userAuth = { token: 'user-token', user: priya };
export const adminAuth = { token: 'admin-token', user: admin };
