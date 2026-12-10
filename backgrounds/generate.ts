import { generateCodes } from './generate-code';
import { generateIndex } from './generate-index';

// Silent when run as the `predev` hook (only warnings/errors), full report otherwise.
const quiet = process.env.npm_lifecycle_event === 'predev';
const log = quiet ? () => {} : console.log.bind(console);
const force = process.argv.includes('--force');

generateIndex(log);
generateCodes({ force, log }).catch((err) => {
  console.error(err);
  process.exit(1);
});
