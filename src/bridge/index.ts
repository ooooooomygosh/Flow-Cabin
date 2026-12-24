import type { Bridge } from '../shared/types.ts';
import { toast, type Events } from '../lib/bus.ts';
import { createWebBridge } from './web.ts';

declare global { interface Window { cabin?: Bridge } }

/** The desktop shell exposes `window.cabin`; a plain browser gets the web version with the same shape. */
export const bridge: Bridge = window.cabin ?? createWebBridge();
export const isDesktop = Boolean(window.cabin);
// What the shell itself has to say, such as a disk that is full (electron/shell/say.ts).
if (isDesktop) addEventListener('cabin:say', (e) => { const { text, action } = (e as CustomEvent<Events['toast']>).detail; toast(text, action); });
