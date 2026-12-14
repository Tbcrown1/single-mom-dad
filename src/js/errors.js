export class ApiError extends Error {
  constructor(code, message, status = 0, details = null) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

/** Turn any thrown value into a calm, user-facing sentence. */
export function friendlyError(err) {
  if (err && err.name === 'ApiError') return err.message;
  if (err && err.name === 'NotAllowedError') return 'Permission was denied. Please allow access in your browser settings and try again.';
  return 'Something went wrong. Please try again.';
}
