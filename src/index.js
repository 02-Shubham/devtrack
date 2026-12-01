import { remind } from './jobs/remind.js';
import { weekly } from './jobs/weekly.js';
import { sync } from './store.js';
import { printChatIds } from './telegram.js';

const [job, ...flags] = process.argv.slice(2);

const jobs = {
  remind: () => remind({ final: flags.includes('--final') }),
  weekly,
  snapshot: async () => {
    const { warnings } = await sync(3);
    warnings.forEach((w) => console.warn(w));
    console.log('History updated.');
  },
  'chat-id': printChatIds,
};

if (!jobs[job]) {
  console.error(`Usage: node src/index.js <${Object.keys(jobs).join('|')}> [--final]`);
  process.exit(1);
}

jobs[job]().catch((e) => {
  console.error(e);
  process.exit(1);
});
