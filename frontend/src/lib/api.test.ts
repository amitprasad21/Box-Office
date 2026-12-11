import { describe, expect, it, vi } from 'vitest';
import { apiRequest } from './api';
import { fetchCall, stubFetch } from '../test/fetchStub';

describe('apiRequest: request building (TC-UNIT-UI-07)', () => {
  it('prefixes the path with /api when VITE_API_URL is empty', async () => {
    vi.stubEnv('VITE_API_URL', '');
    const fetchMock = stubFetch({ status: 200, body: { status: 'ok' } });

    await apiRequest('/health');

    expect(fetchCall(fetchMock).url).toBe('/api/health');
  });

  it('prefixes the path with ${VITE_API_URL}/api when it is set', async () => {
    vi.stubEnv('VITE_API_URL', 'https://api.boxoffice.test');
    const fetchMock = stubFetch({ status: 200, body: { status: 'ok' } });

    await apiRequest('/health');

    expect(fetchCall(fetchMock).url).toBe('https://api.boxoffice.test/api/health');
  });

  it('sends Accept: application/json and GET by default', async () => {
    const fetchMock = stubFetch({ status: 200, body: {} });

    await apiRequest('/events');

    const call = fetchCall(fetchMock);
    expect(call.method).toBe('GET');
    expect(call.headers.get('Accept')).toBe('application/json');
  });

  it('adds Authorization: Bearer <token> when auth.token is stored', async () => {
    localStorage.setItem('auth.token', 'token-123');
    const fetchMock = stubFetch({ status: 200, body: {} });

    await apiRequest('/events');

    expect(fetchCall(fetchMock).headers.get('Authorization')).toBe('Bearer token-123');
  });

  it('sends no Authorization header without a stored token', async () => {
    const fetchMock = stubFetch({ status: 200, body: {} });

    await apiRequest('/events');

    expect(fetchCall(fetchMock).headers.has('Authorization')).toBe(false);
  });

  it('serialises a body as JSON with Content-Type', async () => {
    const fetchMock = stubFetch({ status: 201, body: { id: 'b1' } });

    await apiRequest('/events/e1/book', { method: 'POST', body: { tickets: 2 } });

    const call = fetchCall(fetchMock);
    expect(call.method).toBe('POST');
    expect(call.headers.get('Content-Type')).toBe('application/json');
    expect(call.rawBody).toBe('{"tickets":2}');
  });

  it('sends no Content-Type when there is no body', async () => {
    const fetchMock = stubFetch({ status: 200, body: {} });

    await apiRequest('/bookings/b1/cancel', { method: 'POST' });

    expect(fetchCall(fetchMock).headers.has('Content-Type')).toBe(false);
  });

  it('passes the abort signal through', async () => {
    const fetchMock = stubFetch({ status: 200, body: {} });
    const controller = new AbortController();

    await apiRequest('/events', { signal: controller.signal });

    expect(fetchCall(fetchMock).signal).toBe(controller.signal);
  });

  it('parses a 2xx JSON response', async () => {
    stubFetch({ status: 200, body: { items: [], page: 1, pageSize: 12, total: 0 } });

    await expect(apiRequest('/events')).resolves.toEqual({
      items: [],
      page: 1,
      pageSize: 12,
      total: 0,
    });
  });

  it('returns undefined for 204 No Content', async () => {
    stubFetch({ status: 204 });

    await expect(apiRequest('/events/e1', { method: 'DELETE' })).resolves.toBeUndefined();
  });
});
