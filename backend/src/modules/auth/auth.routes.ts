import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import * as authController from './auth.controller.js';
import { loginBodySchema, registerBodySchema } from './auth.schemas.js';

// Public routes: validate(body) → controller. The rate limiter is mounted on /api/auth in app.ts.
export const authRouter = Router();

authRouter.post('/register', validate({ body: registerBodySchema }), authController.register);
authRouter.post('/login', validate({ body: loginBodySchema }), authController.login);
