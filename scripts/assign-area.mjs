#!/usr/bin/env node
// Console version of the manual Area setup: rename an Area and map every Directory
// whose name matches a pattern (default Mac_*) into it. Safe to re-run: it only
// adds what is missing, so a Mac_* Directory that shows up later is picked up by
// running it again.
//
//   node scripts/assign-area.mjs                 dry run against ~/.pixel-agents
//   node scripts/assign-area.mjs --write         apply (timestamped backup first)
//   node scripts/assign-area.mjs --state DIR     use DIR/layout.json and DIR/config.json
//
// Options: --area "Local to Mac"  --rename-from LOCAL  --match "Mac_*"
//          --dir NAME (repeatable; a Directory not yet in the saved mappings)
//
// Reload the office page after --write: an open page holds the old mappings in
// memory and saves them back on its next change.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const DEFAULTS = { area: 'Local to Mac', renameFrom: 'LOCAL', match: 'Mac_*' };

export function globToRegExp(glob) {
  const body = glob
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.');
  return new RegExp(`^${body}$`);
}

/** Directory names the setup can see: saved mappings, user Directories, --dir extras. */
export function candidateDirectories(config, extras = []) {
  const names = new Set(extras);
  for (const ns of ['standalone', 'vscode']) {
    for (const dir of Object.keys(config?.[ns]?.areaMappings ?? {})) names.add(dir);
  }
  for (const d of config?.directories ?? []) if (typeof d?.name === 'string') names.add(d.name);
  return [...names];
}

/**
 * Pure plan. Returns { layout, config, changes[], error? }; inputs are not mutated.
 * Only the standalone namespace gets new mappings (the web office); renames
 * are carried into both namespaces, as the server does when an Area is renamed.
 */
export function planAssignment(layout, config, opts = {}) {
  const { area, renameFrom, match, extras } = { ...DEFAULTS, extras: [], ...opts };
  const nextLayout = structuredClone(layout);
  const nextConfig = structuredClone(config);
  const changes = [];
  const areas = nextLayout.areas ?? [];
  const has = (label) => areas.some((a) => a.label === label);

  if (!has(area)) {
    if (!has(renameFrom)) {
      return {
        layout,
        config,
        changes,
        error: `No Area "${area}" or "${renameFrom}" in layout. Areas: ${areas.map((a) => a.label).join(', ') || '(none)'}. Pass --rename-from with one of them.`,
      };
    }
    areas.find((a) => a.label === renameFrom).label = area;
    nextLayout.areaTiles = (nextLayout.areaTiles ?? []).map((l) => (l === renameFrom ? area : l));
    for (const ns of ['standalone', 'vscode']) {
      const map = nextConfig[ns]?.areaMappings;
      if (!map) continue;
      for (const [dir, labels] of Object.entries(map)) {
        if (!labels.includes(renameFrom)) continue;
        map[dir] = [...new Set(labels.map((l) => (l === renameFrom ? area : l)))];
      }
    }
    changes.push(`rename Area "${renameFrom}" to "${area}" (layout tiles and mappings)`);
  }

  const re = globToRegExp(match);
  nextConfig.standalone ??= {};
  nextConfig.standalone.areaMappings ??= {};
  const map = nextConfig.standalone.areaMappings;
  for (const dir of candidateDirectories(config, extras)
    .filter((d) => re.test(d))
    .sort()) {
    const labels = map[dir] ?? [];
    if (labels.includes(area)) continue;
    map[dir] = [...labels, area];
    changes.push(`map ${dir} to "${area}"`);
  }
  return { layout: nextLayout, config: nextConfig, changes };
}

function writeJsonAtomic(file, data) {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

export function parseArgs(argv) {
  const o = {
    ...DEFAULTS,
    state: path.join(os.homedir(), '.pixel-agents'),
    write: false,
    extras: [],
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = () => argv[++i];
    if (a === '--write') o.write = true;
    else if (a === '--state') o.state = val();
    else if (a === '--area') o.area = val();
    else if (a === '--rename-from') o.renameFrom = val();
    else if (a === '--match') o.match = val();
    else if (a === '--dir') o.extras.push(val());
    else throw new Error(`Unknown argument: ${a}`);
  }
  return o;
}

export function run(argv, log = console.log) {
  const o = parseArgs(argv);
  const layoutFile = path.join(o.state, 'layout.json');
  const configFile = path.join(o.state, 'config.json');
  const layout = JSON.parse(fs.readFileSync(layoutFile, 'utf-8'));
  const config = fs.existsSync(configFile) ? JSON.parse(fs.readFileSync(configFile, 'utf-8')) : {};
  const plan = planAssignment(layout, config, o);
  if (plan.error) {
    log(plan.error);
    return 1;
  }
  if (plan.changes.length === 0) {
    log(`Nothing to do: "${o.area}" exists and every ${o.match} Directory is mapped to it.`);
    return 0;
  }
  log(`${o.write ? 'Applying' : 'Dry run, would change'} (${o.state}):`);
  for (const c of plan.changes) log(`  - ${c}`);
  if (!o.write) {
    log('Nothing written. Add --write to apply.');
    return 0;
  }
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, '').replace('T', '-');
  for (const f of [layoutFile, configFile]) {
    if (fs.existsSync(f)) fs.copyFileSync(f, `${f}.bak-${stamp}`);
  }
  log(`Backups: layout.json.bak-${stamp}, config.json.bak-${stamp}`);
  if (plan.changes.some((c) => c.startsWith('rename'))) writeJsonAtomic(layoutFile, plan.layout);
  writeJsonAtomic(configFile, plan.config);
  log('Written. Reload the office page now, or it may save its old mappings back over these.');
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exit(run(process.argv.slice(2)));
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
