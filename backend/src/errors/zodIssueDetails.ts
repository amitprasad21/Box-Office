import type { ZodError } from 'zod';
import type { ErrorDetail } from './AppError.js';

/** One detail per issue, field as a dotted path; each unknown key is named (API-SPECIFICATION 2.1). */
export function zodIssueDetails(err: ZodError): ErrorDetail[] {
  return err.issues.flatMap((issue) => {
    if (issue.code === 'unrecognized_keys') {
      return issue.keys.map((key) => ({
        field: [...issue.path, key].join('.'),
        message: 'Unrecognized key.',
      }));
    }
    return [{ field: issue.path.join('.'), message: issue.message }];
  });
}
