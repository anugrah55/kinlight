// Small promise helpers so story scripts read top to bottom: await say(...), await ask(...).
import { g } from './game.ts';
import { DialogScene, ChoiceScene, TextEntryScene } from './ui/dialog.ts';

export function say(text: string, speaker?: string): Promise<void> {
  return new Promise((resolve) => g.scenes.push(new DialogScene(text, { speaker }, resolve)));
}

/** say several lines in a row */
export async function sayAll(lines: string | string[], speaker?: string): Promise<void> {
  for (const l of Array.isArray(lines) ? lines : [lines]) await say(l, speaker);
}

/** a question with a list of answers; resolves with the index (cancel gives `cancel`, default the last) */
export function ask(text: string, options: string[], opts: { speaker?: string; cancel?: number } = {}): Promise<number> {
  return new Promise((resolve) => {
    const box = new DialogScene(text, { speaker: opts.speaker, hold: true }, () => {
      g.scenes.push(new ChoiceScene(options, (n) => {
        g.scenes.pop(box);
        resolve(n < 0 ? opts.cancel ?? options.length - 1 : n);
      }, { cancel: opts.cancel ?? options.length - 1 }));
    });
    g.scenes.push(box);
  });
}

export async function yesNo(text: string, speaker?: string): Promise<boolean> {
  return (await ask(text, ['Yes', 'No'], { speaker, cancel: 1 })) === 0;
}

export function enterText(prompt: string, initial: string, max: number): Promise<string | null> {
  return new Promise((resolve) => g.scenes.push(new TextEntryScene(prompt, initial, max, resolve)));
}
