import { useMutation } from '@tanstack/react-query';
import { apiRequest, type AuthResponse } from '../../lib/api';

export interface LoginBody {
  email: string;
  password: string;
}

/** POST /api/auth/login (mutation, no query key). A 401 here is a form error (DEC-060). */
export function useLogin() {
  return useMutation({
    mutationFn: (body: LoginBody) =>
      apiRequest<AuthResponse>('/auth/login', { method: 'POST', body }),
  });
}

export interface RegisterBody extends LoginBody {
  name: string;
}

/** POST /api/auth/register: creates a USER and returns a session (auto-login, DEC-025). */
export function useRegister() {
  return useMutation({
    mutationFn: (body: RegisterBody) =>
      apiRequest<AuthResponse>('/auth/register', { method: 'POST', body }),
  });
}
