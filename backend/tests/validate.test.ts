import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { validate } from '../src/middleware/validate.js';
import { idParamsSchema, trimmedString } from '../src/modules/shared/schemas.js';
import { detailFields, errorOf, expectError } from './helpers/expectError.js';

const bodySchema = z.strictObject({
  name: trimmedString(1, 10),
  seat: z.strictObject({ row: z.number().int() }).optional(),
});
const querySchema = z.strictObject({ q: trimmedString(1, 10).optional() });

/** Throwaway app: echoes what the controller sees after validate. */
function testApp() {
  const app = express();
  app.use(express.json());
  app.post(
    '/things/:id',
    validate({ params: idParamsSchema, query: querySchema, body: bodySchema }),
    (req, res) => {
      res.json({ body: req.body as unknown, query: req.query, params: req.params });
    },
  );
  app.use(errorHandler);
  return app;
}

const ID = '3f2b8c1e-6a4d-4e8b-9c21-7d5e0a9b1c34';

describe('validate middleware (DEC-023, DEC-058, BR-28)', () => {
  it('rejects an unknown body key with the key as the detail field', async () => {
    const res = await request(testApp()).post(`/things/${ID}`).send({ name: 'a', role: 'ADMIN' });
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(res)).toEqual(['role']);
  });

  it('rejects a malformed UUID path param with field "id"', async () => {
    const res = await request(testApp()).post('/things/not-a-uuid').send({ name: 'a' });
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(res)).toEqual(['id']);
  });

  it('rejects an unknown query param', async () => {
    const res = await request(testApp()).post(`/things/${ID}?sort=name`).send({ name: 'a' });
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(res)).toEqual(['sort']);
  });

  it('reports nested fields as dotted paths with a message', async () => {
    const res = await request(testApp())
      .post(`/things/${ID}`)
      .send({ name: 'a', seat: { row: 'A' } });
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(res)).toEqual(['seat.row']);
    expect(errorOf(res).details?.[0]?.message).toMatch(/\w/);
  });

  it('applies trimming before length limits, so whitespace-only fails', async () => {
    const res = await request(testApp()).post(`/things/${ID}`).send({ name: '   ' });
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(detailFields(res)).toEqual(['name']);
  });

  it('replaces body, query and params with the parsed, transformed values', async () => {
    const res = await request(testApp())
      .post(`/things/${ID}?q=%20%20rock%20`)
      .send({ name: '  Priya  ' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ body: { name: 'Priya' }, query: { q: 'rock' }, params: { id: ID } });
  });

  it('treats a missing body as an empty object', async () => {
    const app = express();
    app.post('/empty', validate({ body: z.strictObject({}) }), (_req, res) => {
      res.status(204).end();
    });
    app.use(errorHandler);
    expect((await request(app).post('/empty')).status).toBe(204);
  });
});
