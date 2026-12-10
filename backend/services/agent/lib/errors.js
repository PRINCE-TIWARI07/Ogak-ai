export class HttpError extends Error {
  constructor(status, message, code = undefined) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
  }
}

export const badRequest = (message) => new HttpError(400, message, "bad_request");
export const unauthorized = (message) => new HttpError(401, message, "unauthorized");
export const forbidden = (message) => new HttpError(403, message, "forbidden");
export const notFound = (message) => new HttpError(404, message, "not_found");
export const tooLarge = (message) => new HttpError(413, message, "too_large");
export const upstream = (message) => new HttpError(502, message, "upstream_error");
export const notImplemented = (message) => new HttpError(501, message, "not_implemented");

export const isAbortError = (error) =>
  error?.name === "AbortError" || error?.code === "ABORT_ERR";
