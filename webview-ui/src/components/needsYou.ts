import { skyAt } from '../office/engine/skyCycle.js';

/** The tool rows an agent has open, reduced to what the alert needs. */
interface ToolRow {
  status?: string;
  done: boolean;
  permissionWait?: boolean;
}

/** Agents with a permission prompt still open (a not-done tool waiting on the
 *  user). Drives the whole-screen "needs you" edge; it goes empty the moment
 *  the permission is answered and the tool resumes or finishes. */
export function agentsNeedingPermission(
  agentTools: Readonly<Record<number, readonly ToolRow[] | undefined>>,
): number[] {
  const ids: number[] = [];
  for (const [key, tools] of Object.entries(agentTools)) {
    if (tools?.some((t) => t.permissionWait && !t.done)) ids.push(Number(key));
  }
  return ids;
}

/** Whether the sky is in its night half at hour fraction `t` (the stars-out
 *  test the fast-forward button uses). The alert is pink then, purple else. */
export function needsYouSkyIsNight(t: number): boolean {
  return skyAt(t).starAlpha >= 0.5;
}

/** One line of the needs-you log: who is stuck and on which tool. */
export interface NeedsYouEntry {
  id: number;
  name: string;
  /** The open tool's status text, e.g. "Running: gh run watch". */
  tool: string;
}

interface ToolLine extends ToolRow {
  status: string;
}

/** The log's rows, in agent id order: each agent with a permission prompt open, with the tool it waits on. */
export function needsYouEntries(
  agentTools: Readonly<Record<number, readonly ToolLine[] | undefined>>,
  getName: (agentId: number) => string,
): NeedsYouEntry[] {
  const entries: NeedsYouEntry[] = [];
  for (const [key, tools] of Object.entries(agentTools)) {
    const open = tools?.find((t) => t.permissionWait && !t.done);
    if (open) entries.push({ id: Number(key), name: getName(Number(key)), tool: open.status });
  }
  return entries.sort((a, b) => a.id - b.id);
}

/** "42s" under a minute, then "3m 05s". */
export function formatWait(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  if (total < 60) return `${total}s`;
  return `${Math.floor(total / 60)}m ${String(total % 60).padStart(2, '0')}s`;
}

/** What each waiting agent is asking for: the status line of every tool still
 *  blocked on a permission answer ("Running: git push", "Editing foo.ts").
 *  Keyed by agent id; agents with nothing pending are absent. */
export function permissionRequests(
  agentTools: Readonly<Record<number, readonly ToolRow[] | undefined>>,
): Record<number, string[]> {
  const out: Record<number, string[]> = {};
  for (const [key, tools] of Object.entries(agentTools)) {
    const asks = (tools ?? []).filter((t) => t.permissionWait && !t.done);
    if (asks.length > 0) out[Number(key)] = asks.map((t) => t.status || 'a tool');
  }
  return out;
}
