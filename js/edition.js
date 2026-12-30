// Which edition this copy of the game is. Only scripts/build.mjs --edition changes this line, in a built copy.
//   'full':   the test candidate with Doña Lupe, Ellie, their scenes and the story cards (all review-required drafts).
//   'garden': the standalone garden-simulation beta. Characters, scenes and story cards are left out until their
//             reviews clear (CLAUDE.md release holds); a neutral "Garden notes" voice gives the same hints.
// Rules, save format, Library pages, requests and backups are identical in both editions.
export const EDITION = 'garden';
export const GARDEN = EDITION === 'garden';
