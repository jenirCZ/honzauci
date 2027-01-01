// Seznam disciplín. Každá je { id, limit, create, input, score, progress, done, advance } – stejná pravidla v telefonu i na serveru.
import { trap, skeet, bezici, stovka, plechy } from './terce.js';
import { kachny, bazanti, nahanka, noc } from './lov.js';
export const HRY = { kachny, trap, bezici, bazanti, nahanka, skeet, noc, plechy, stovka };
export const PORADI = Object.keys(HRY);
