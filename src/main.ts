// Kinlight starts here: set up the screen, keyboard, sound and the title screen, then run the loop.
import { Screen } from './engine/screen.ts';
import { Input } from './engine/input.ts';
import { SceneStack, runLoop } from './engine/scene.ts';
import { g } from './game/game.ts';
import { Audio } from './game/audio.ts';
import { tickTasks } from './game/tasks.ts';
import { fx } from './game/fx.ts';
import { TitleScene } from './game/title.ts';

const canvas = document.getElementById('screen') as HTMLCanvasElement;
g.params = new URLSearchParams(location.search);
g.screen = new Screen(canvas);
g.input = new Input(window);
g.scenes = new SceneStack();
g.audio = new Audio(g.params.has('mute'));
g.input.onFirstInput = () => g.audio.unlock();
canvas.focus();
addEventListener('pointerdown', () => { canvas.focus(); g.audio.unlock(); });

g.scenes.push(new TitleScene());

// handy for poking at the game from the browser console while developing
if (location.hostname === 'localhost' || g.params.has('debug')) Object.assign(window, { kinlight: { g, fx } });

runLoop(
  (dt) => {
    g.time += dt;
    g.input.step(dt);
    g.scenes.update(dt);
    tickTasks(dt);
    fx.update(dt);
    if (g.save) g.save.playTime += dt;
  },
  () => {
    const ctx = g.screen.ctx;
    g.scenes.draw(ctx);
    fx.draw(ctx);
    g.screen.present();
  },
);
