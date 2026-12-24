// Writes where a thing stands and how clearly it is seen, and only what is not there yet. What was written is remembered with the thing itself and not with its name:
// another one that takes the same place, as when a room has no need of some buttons and the next one has, is new and is told everything.
const told = new WeakMap<object, string>();
type Thing = { style: { transform: string; opacity: string } };
export function set(el: Thing, t: string, a: number): void { const o = a < .004 ? 0 : a > .996 ? 1 : +a.toFixed(3), k = `${t}|${o}`; if (told.get(el) === k) return; told.set(el, k); el.style.transform = t; el.style.opacity = String(o); }
