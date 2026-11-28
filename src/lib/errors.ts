export class AppError extends Error {
  constructor(message: string, readonly status: number, readonly code: string) {
    super(message);
    this.name = "AppError";
  }
}
export class ValidationError extends AppError { constructor(m: string) { super(m, 400, "invalid_input"); } }
export class UnauthorizedError extends AppError { constructor(m = "Sign in required") { super(m, 401, "unauthorized"); } }
export class ForbiddenError extends AppError { constructor(m = "You don't have permission to do that") { super(m, 403, "forbidden"); } }
export class NotFoundError extends AppError { constructor(m = "Not found") { super(m, 404, "not_found"); } }
export class RateLimitError extends AppError { constructor(m = "Too many requests, please wait a moment") { super(m, 429, "rate_limited"); } }
export class SetupError extends AppError { constructor(m: string) { super(m, 503, "not_configured"); } }
