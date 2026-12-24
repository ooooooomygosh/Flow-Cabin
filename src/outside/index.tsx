// Beyond the window: where it is, time of day and weather there, and the sounds that belong to it.
import './outside.css';
export { canDoze, chooseHour, chooseKind, heard, initOutside, letGo, levelOf, moveTo, night, onFlash, outside, pretend, setFollow, setLevel, startBed, startDoze, stopDoze, strike, toggleSound, weather } from './store.ts';
export { minutesLeft } from './doze.ts';
export { NAMES, SLIDERS } from './words.ts';
export { inWords } from './weather.ts';
export { Marks, useKnob, type Mark } from './scale.tsx';
export { Outside, Sign, openWindow } from './Window.tsx';
