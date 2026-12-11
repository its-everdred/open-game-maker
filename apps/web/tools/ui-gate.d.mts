type Table = Record<string, Record<string, number>>;

export const BASELINE: string;
export function lineRules(file: string, line: string): string[];
export function stripComments(source: string): string;
export function scanSources(root?: string): Record<string, Record<string, number[]>>;
export function counts(found: Record<string, Record<string, number[]>>): Table;
export function grown(next: Table, allowed: Table): { file: string; rule: string; count: number; allowed: number }[];
