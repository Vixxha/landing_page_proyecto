export function normalizeRut(value: string): string;
export function validRut(value: string): boolean;
export function normalizePhone(value: string): string;
export function validBirth(value: string, today?: Date): boolean;
export function normalizeDocument(type: string, value: string): string;
export function validDocument(type: string, value: string): boolean;
export function extractRut(payload: string): string | null;
