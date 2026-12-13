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
