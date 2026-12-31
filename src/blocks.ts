// src/blocks.ts
import { Block, DividerVariant } from './model';

export type SectionRange = {
  start: number;
  end: number;
};

export function getDividerVariant(block: Block): DividerVariant {
  if (block.type !== 'divider') return 'plain';
  return block.variant === 'start' || block.variant === 'end' ? block.variant : 'plain';
}

export function removeBlockOfType(
  blocks: Block[],
  selId: string,
  targetType?: Block['type']
): { nextBlocks: Block[]; nextSelId: string } {
  const removeIdx = blocks.findIndex((b) => b.id === selId && (!targetType || b.type === targetType));
  if (removeIdx < 0) {
    return { nextBlocks: blocks, nextSelId: selId };
  }

  const nextBlocks = blocks.filter((_, idx) => idx !== removeIdx);
  const fallback = nextBlocks[Math.min(removeIdx, nextBlocks.length - 1)];
  return { nextBlocks, nextSelId: fallback ? fallback.id : '' };
}

export function findNearestHeadingText(blocks: Block[], index: number): string {
  const from = Math.min(index - 1, blocks.length - 1);
  for (let i = from; i >= 0; i -= 1) {
    const b = blocks[i];
    if (b.type === 'heading') {
      const text = b.text.trim();
      if (text) return text;
    }
  }
  return '';
}

export function findSectionRange(blocks: Block[], selId: string): SectionRange | null {
  const idx = blocks.findIndex((b) => b.id === selId);
  if (idx < 0) return null;

  let startIdx = -1;
  for (let i = idx; i >= 0; i -= 1) {
    const v = getDividerVariant(blocks[i]);
    if (v === 'start') {
      startIdx = i;
      break;
    }
    if (v === 'end' && i < idx) {
      break;
    }
  }

  if (startIdx >= 0) {
    for (let i = startIdx + 1; i < blocks.length; i += 1) {
      const v = getDividerVariant(blocks[i]);
      if (v === 'end') {
        return i >= idx ? { start: startIdx, end: i } : null;
      }
      if (v === 'start') {
        break;
      }
    }
  }

  if (blocks[idx].type === 'heading') {
    let end = idx;
    for (let i = idx + 1; i < blocks.length; i += 1) {
      const b = blocks[i];
      if (b.type === 'heading' || getDividerVariant(b) === 'end') {
        break;
      }
      end = i;
    }
    return { start: idx, end };
  }

  return null;
}

export function moveSection(blocks: Block[], selId: string, delta: -1 | 1): Block[] {
  const range = findSectionRange(blocks, selId);
  if (!range) return blocks;

  const section = blocks.slice(range.start, range.end + 1);

  if (delta === -1) {
    if (range.start === 0) return blocks;
    const prevIdx = range.start - 1;
    const prevRange = findSectionRange(blocks, blocks[prevIdx].id);
    const swapStart = prevRange && prevRange.end === prevIdx ? prevRange.start : prevIdx;
    const neighbor = blocks.slice(swapStart, range.start);
    return [
      ...blocks.slice(0, swapStart),
      ...section,
      ...neighbor,
      ...blocks.slice(range.end + 1),
    ];
  }

  if (range.end >= blocks.length - 1) return blocks;
  const nextIdx = range.end + 1;
  const nextRange = findSectionRange(blocks, blocks[nextIdx].id);
  const swapEnd = nextRange && nextRange.start === nextIdx ? nextRange.end : nextIdx;
  const neighbor = blocks.slice(nextIdx, swapEnd + 1);
  return [
    ...blocks.slice(0, range.start),
    ...neighbor,
    ...section,
    ...blocks.slice(swapEnd + 1),
  ];
}

export function jumpRangeUp(blocks: Block[], startId: string, endId: string): Block[] {
  const a = blocks.findIndex(b => b.id === startId);
  const b = blocks.findIndex(b => b.id === endId);
  if (a < 0 || b < 0) return blocks;

  const lo = Math.min(a, b);
  const hi = Math.max(a, b);

  let targetIdx = -1;
  for (let i = lo - 1; i >= 0; i--) {
    if (blocks[i].type === 'heading') {
      targetIdx = i;
      break;
    }
  }
  if (targetIdx < 0) return blocks;

  return [
    ...blocks.slice(0, targetIdx),
    ...blocks.slice(lo, hi + 1),
    ...blocks.slice(targetIdx, lo),
    ...blocks.slice(hi + 1)
  ];
}

export function jumpRangeDown(blocks: Block[], startId: string, endId: string): Block[] {
  const a = blocks.findIndex(b => b.id === startId);
  const b = blocks.findIndex(b => b.id === endId);
  if (a < 0 || b < 0) return blocks;

  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const range = blocks.slice(lo, hi + 1);

  let headingCount = 0;
  let secondIdx = -1;
  
  for (let i = hi + 1; i < blocks.length; i++) {
    if (blocks[i].type === 'heading') {
      headingCount++;
      if (headingCount === 2) {
        secondIdx = i;
        break;
      }
    }
  }

  if (secondIdx >= 0) {
    return [
      ...blocks.slice(0, lo),
      ...blocks.slice(hi + 1, secondIdx),
      ...range,
      ...blocks.slice(secondIdx)
    ];
  }

  return [
    ...blocks.slice(0, lo),
    ...blocks.slice(hi + 1),
    ...range
  ];
}

export function stepRangeByOne(blocks: Block[], startId: string, endId: string, delta: -1 | 1): Block[] {
  const a = blocks.findIndex(b => b.id === startId);
  const b = blocks.findIndex(b => b.id === endId);
  if (a < 0 || b < 0) return blocks;

  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const range = blocks.slice(lo, hi + 1);

  if (delta === -1) {
    if (lo === 0) return blocks;
    return [
      ...blocks.slice(0, lo - 1),
      ...range,
      blocks[lo - 1],
      ...blocks.slice(hi + 1)
    ];
  }

  if (hi >= blocks.length - 1) return blocks;
  return [
    ...blocks.slice(0, lo),
    blocks[hi + 1],
    ...range,
    ...blocks.slice(hi + 2)
  ];
}
