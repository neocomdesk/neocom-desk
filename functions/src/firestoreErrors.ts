const ALREADY_EXISTS = 6;

export const isAlreadyExists = (err: unknown): boolean =>
  typeof err === 'object' && err !== null && (err as { code?: unknown }).code === ALREADY_EXISTS;
