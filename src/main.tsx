// Which window this is. Those on the desktop load only what they show.
import { createRoot } from 'react-dom/client';
import { bridge } from './bridge/index.ts';
import './ui/tokens.css';
import './ui/ui.css';

const { isMini, self } = bridge.window, page = document.documentElement.classList, root = () => createRoot(document.getElementById('root')!);
if (isMini) { page.add('is-mini'); const { MiniWindow } = await import('./mini/MiniWindow.tsx'); root().render(<MiniWindow />); }
else if (self === 'player') { page.add('is-float'); const { PlayerWindow } = await import('./float/Player.tsx'); root().render(<PlayerWindow />); }
else if (self === 'words') { page.add('is-words'); const { DeskWords } = await import('./float/Desk.tsx'); root().render(<DeskWords />); }
else await import('./start.tsx');
