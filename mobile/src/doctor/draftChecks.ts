import type { Draft } from './threadsApi';

/** The server's own untouched fixed text. A doctor's approval is never blocked by wording (decision by Taha, 2026-12-08). */
export const isFixedDraft = (d: Draft): boolean => d.status === 'draft' && d.author === 'ai' && d.soap.generatedBy === 'code';
