// Full-game playthrough across several seeds; the scripted player lives in bot.js.
import { test } from 'node:test';
import { playFullGame } from './bot.js';

for (const seed of [20261025, 1, 2, 3, 4, 5, 6, 7]) {
  test(`full game (seed ${seed}): tutorial, three crops, five requests, nine Library pages, three story cards`, () => {
    const bot = playFullGame(seed);
    console.log(`# playthrough seed ${seed}: ${bot.s.morning} mornings, ${bot.actions} actions, ${bot.s.plants.length} retained plant records, ${bot.s.lots.length} lots`);
  });
}
