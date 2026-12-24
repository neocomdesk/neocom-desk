import { runFactionWarfareBackfill } from '../../functions/lib/publicDataFactionWarfareHistory.js';

await runFactionWarfareBackfill(process.env);
