// Every test sees the rituals with their banks loaded, as the app does after boot.
import { loadBanks } from '../../src/puzzles/banks.ts';

await loadBanks();
