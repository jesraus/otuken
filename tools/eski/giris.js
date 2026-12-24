// Ötüken - entry of the old browsers' bundle (tools/build-eski.mjs)
import { start } from './yerlesim.js';
performance.mark('eski-basladi');
start();
performance.mark('eski-yerlesim');
// (the loading line is painted first: the game itself takes such a computer a few seconds)
setTimeout(() => { import('../../src/main.js').then(() => performance.mark('eski-oyun')).catch((e) => console.error(e)); }, 30);
