#!/usr/bin/env node
import { main } from '../src/cli.js';
import { check } from '../src/check.js';
import { finalize } from '../src/report.js';

await main({
  name: 'og-preview-check',
  usage: 'og-preview-check <url> [more urls] [options]',
  description: 'Shows what X, LinkedIn, WhatsApp or Slack will display when someone shares your link,\nand what is missing or broken.',
  positional: 'urls',
  flags: { '--timeout': { key: 'timeout', value: true, metavar: 'seconds', parse: Number, help: 'Request timeout (default: 10)' } },
  run: async (opts) => {
    const results = [];
    for (const u of opts.urls) results.push(await check(u, { timeoutMs: (opts.timeout ?? 10) * 1000 }));
    if (results.length === 1) return results[0];
    return finalize({ tool: 'og-preview-check', header: results.map((r) => `${r.summary.high ? 'FIX ' : 'OK  '} ${r.url}`), results, findings: results.flatMap((r) => r.findings), okMessage: 'Every link preview has what it needs.' });
  },
});
