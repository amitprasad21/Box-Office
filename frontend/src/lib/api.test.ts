import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  NetworkError,
  apiRequest,
  buildQuery,
  fieldErrors,
  setOnUnauthenticated,
} from './api';
import { errorBody, fetchCall, stubFetch } from '../test/fetchStub';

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

describe('apiRequest: errors (TC-UNIT-UI-07)', () => {
  it('throws ApiError with status, code and message from the envelope', async () => {
    stubFetch({
      status: 409,
      body: errorBody('INSUFFICIENT_SEATS', 'Only 3 seats are available.'),
    });

    const error = await apiRequest('/events/e1/book', {
      method: 'POST',
      body: { tickets: 4 },
    }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 409,
      code: 'INSUFFICIENT_SEATS',
      message: 'Only 3 seats are available.',
      details: [],
    });
  });

  it('keeps VALIDATION_ERROR details', async () => {
    const details = [{ field: 'tickets', message: 'Tickets must be at least 1.' }];
    stubFetch({
      status: 400,
      body: errorBody('VALIDATION_ERROR', 'Request validation failed.', details),
    });

    await expect(apiRequest('/events/e1/book', { method: 'POST', body: {} })).rejects.toMatchObject(
      {
        status: 400,
        code: 'VALIDATION_ERROR',
        details,
      },
    );
  });

  it('maps a non-envelope error (HTML 502 from a proxy) to INTERNAL_ERROR', async () => {
    stubFetch({
      status: 502,
      text: '<html><body>Bad gateway</body></html>',
      contentType: 'text/html',
    });

    const error = await apiRequest('/events').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 502, code: 'INTERNAL_ERROR' });
    expect((error as ApiError).message).not.toContain('<html>');
  });

  it('maps a JSON error without the envelope shape to INTERNAL_ERROR', async () => {
    stubFetch({ status: 500, body: { message: 'boom' } });

    await expect(apiRequest('/events')).rejects.toMatchObject({
      status: 500,
      code: 'INTERNAL_ERROR',
    });
  });

  it('throws NetworkError when fetch rejects', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch')),
    );

    const error = await apiRequest('/events').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(NetworkError);
    expect(error).not.toBeInstanceOf(ApiError);
  });

  it('rethrows an abort unchanged so query cancellation is not reported as a network failure', async () => {
    const abort = new DOMException('The operation was aborted.', 'AbortError');
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValue(abort));

    await expect(apiRequest('/events')).rejects.toBe(abort);
  });
});

describe('apiRequest: 401 handling (TC-UNIT-UI-08, DEC-060)', () => {
  afterEach(() => setOnUnauthenticated(null));

  it('calls the registered handler on a 401 from /events, then throws', async () => {
    const onUnauthenticated = vi.fn();
    setOnUnauthenticated(onUnauthenticated);
    stubFetch({ status: 401, body: errorBody('UNAUTHENTICATED', 'Authentication required.') });

    await expect(apiRequest('/events')).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHENTICATED',
    });
    expect(onUnauthenticated).toHaveBeenCalledTimes(1);
  });

  it.each(['/auth/login', '/auth/register'])(
    'does not call the handler on a 401 from %s (a form error, not session expiry)',
    async (path) => {
      const onUnauthenticated = vi.fn();
      setOnUnauthenticated(onUnauthenticated);
      stubFetch({ status: 401, body: errorBody('UNAUTHENTICATED', 'Invalid email or password.') });

      await expect(apiRequest(path, { method: 'POST', body: {} })).rejects.toMatchObject({
        status: 401,
      });
      expect(onUnauthenticated).not.toHaveBeenCalled();
    },
  );

  it('does not call the handler for other error statuses', async () => {
    const onUnauthenticated = vi.fn();
    setOnUnauthenticated(onUnauthenticated);
    stubFetch({ status: 403, body: errorBody('FORBIDDEN') });

    await expect(apiRequest('/events?includePast=true')).rejects.toMatchObject({ status: 403 });
    expect(onUnauthenticated).not.toHaveBeenCalled();
  });
});

describe('fieldErrors', () => {
  it('maps VALIDATION_ERROR details to { field: message }, keeping the first per field', () => {
    const error = new ApiError(400, 'VALIDATION_ERROR', 'Request validation failed.', [
      { field: 'name', message: 'Name is required.' },
      { field: 'email', message: 'Enter a valid email address.' },
      { field: 'name', message: 'Name is too long.' },
    ]);

    expect(fieldErrors(error)).toEqual({
      name: 'Name is required.',
      email: 'Enter a valid email address.',
    });
  });

  it('returns an empty object for other errors', () => {
    expect(fieldErrors(new ApiError(409, 'EMAIL_TAKEN', 'Taken.'))).toEqual({});
    expect(fieldErrors(new NetworkError())).toEqual({});
    expect(fieldErrors(new Error('x'))).toEqual({});
    expect(fieldErrors(undefined)).toEqual({});
  });
});

describe('buildQuery', () => {
  it('returns an empty string when nothing is set', () => {
    expect(buildQuery({})).toBe('');
    expect(buildQuery({ name: undefined, venue: '', category: null })).toBe('');
  });

  it('omits undefined, null and empty values and keeps the order given', () => {
    expect(
      buildQuery({ category: 'CONCERT', name: '', venue: undefined, page: 1, pageSize: 12 }),
    ).toBe('?category=CONCERT&page=1&pageSize=12');
  });

  it('keeps zero and false', () => {
    expect(buildQuery({ minPriceCents: 0, includePast: false })).toBe(
      '?minPriceCents=0&includePast=false',
    );
  });

  it('encodes user input with URLSearchParams', () => {
    expect(buildQuery({ name: 'rock & roll', venue: 'a=b?' })).toBe(
      '?name=rock+%26+roll&venue=a%3Db%3F',
    );
  });
});
