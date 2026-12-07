export class RegistrationJustificationRequired extends Error {}
export function detectRegistrationVersion(fetcher?: typeof fetch): Promise<1 | 2>;
export function saveRegistration(payload: unknown, fetcher?: typeof fetch, version?: 1 | 2): Promise<string>;
