/**
 * Where the sky village stands and which woods trees must keep out of its way. Pure and DOM-free;
 * skyDraw draws with it.
 */
import { SKY_VILLAGE_WIDTH } from '../../constants.js';

/** The big oval tree stands at this fraction of the width; the village starts right after it. */
export const VILLAGE_CYPRESS_FRACTION = 0.61;
/** Gap from the cypress to the first house, sprite px. */
export const VILLAGE_CYPRESS_GAP = 24;
/** A woods tree this close (sprite px) to the village's span, on either side, keeps out of it. */
export const VILLAGE_TREE_MARGIN = 9;

/** The village's left edge in device px: right beside the oval tree, at any width. */
export function villageLeft(width: number, px: number): number {
  return Math.round((VILLAGE_CYPRESS_FRACTION * width) / px) * px + VILLAGE_CYPRESS_GAP * px;
}

/** A woods tree's height in sprite px: what drawWoodTree draws for this size. */
export function woodTreeHeight(size: number, pine: boolean): number {
  return pine ? (3 + Math.floor(size / 3)) * 5 + 5 : size * 4;
}

/**
 * True when a woods tree standing at `cx` on `foot` would stand up over the horizon (`base`) in
 * front of the village and hide a house. Such a tree is not drawn.
 */
export function treeHidesVillage(
  cx: number,
  foot: number,
  size: number,
  pine: boolean,
  base: number,
  width: number,
  px: number,
): boolean {
  const from = villageLeft(width, px) - VILLAGE_TREE_MARGIN * px;
  const to = villageLeft(width, px) + (SKY_VILLAGE_WIDTH + VILLAGE_TREE_MARGIN) * px;
  const crowned = foot - woodTreeHeight(size, pine) * px < base;
  return crowned && cx >= from && cx <= to;
}
