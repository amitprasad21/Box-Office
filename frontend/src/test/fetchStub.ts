import { vi } from 'vitest';

export interface StubResponse {
  status: number;
  body?: unknown;
  /** Raw text body instead of JSON, e.g. a proxy's HTML error page. */
  text?: string;
  contentType?: string;
}

/** Queues responses for `fetch` (DEC-061: vi.stubGlobal, no MSW). Returns the mock. */
export function stubFetch(...responses: StubResponse[]) {
  const fn = vi.fn<typeof fetch>();
  for (const r of responses) {
    fn.mockImplementationOnce(async () => {
      const payload =
        r.text ?? (r.body === undefined || r.status === 204 ? null : JSON.stringify(r.body));
      return new Response(payload, {
        status: r.status,
        headers: { 'Content-Type': r.contentType ?? 'application/json' },
      });
    });
  }
  vi.stubGlobal('fetch', fn);
  return fn;
}

/** The URL, method, headers and parsed body of the n-th fetch call. */
export function fetchCall(fn: ReturnType<typeof stubFetch>, n = 0) {
  const [input, init = {}] = fn.mock.calls[n];
  const headers = new Headers(init.headers);
  return {
    url: String(input),
    method: init.method ?? 'GET',
    headers,
    body: typeof init.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
    rawBody: init.body,
    signal: init.signal,
  };
}

/** The API error envelope (API-SPECIFICATION §2.1). */
export function errorBody(
  code: string,
  message = 'Server message.',
  details?: { field: string; message: string }[],
) {
  return { error: { code, message, ...(details ? { details } : {}) } };
}
