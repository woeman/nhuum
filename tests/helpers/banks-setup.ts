// Every test sees the rituals with their banks and solutions loaded, as the app does once a board opens.
import { loadSolutions } from '../../src/puzzles/banks.ts';

await loadSolutions();
