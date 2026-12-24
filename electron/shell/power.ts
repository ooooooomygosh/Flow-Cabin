import { powerSaveBlocker } from 'electron';
/** Keeps the screen on while there is something to listen to or to finish. */
export function createAwake() {
  let id: number | null = null;
  return (want: boolean): void => { if (want === (id !== null)) return; if (want) id = powerSaveBlocker.start('prevent-display-sleep'); else { powerSaveBlocker.stop(id!); id = null; } };
}
