/** An error the user should see, with the HTTP status to return. */
export class StoreError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "StoreError";
  }
}

export const notFound = (what: string) => new StoreError(404, `${what} not found`);
export const badRequest = (msg: string) => new StoreError(400, msg);
export const forbidden = (msg = "You do not have access to this") => new StoreError(403, msg);
