import { runPublicFactionWarfare } from '../../functions/lib/publicDataFactionWarfare.js';
import { runPublicLawlessSystems } from '../../functions/lib/publicDataLawlessSystems.js';

const results = await Promise.allSettled([
  runPublicLawlessSystems(process.env),
  runPublicFactionWarfare(process.env),
]);
const errors = results.flatMap((r) => (r.status === 'rejected' ? [r.reason] : []));
if (errors.length > 0) throw new AggregateError(errors, errors.map((e) => e.message).join('; '));
