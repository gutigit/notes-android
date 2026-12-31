// src/noteOps.ts
import { Block, Note } from './model';

export type NewBlockKind = 'heading' | 'text' | 'divider';

let localIdSeq = 1;

export function makeEntityId(prefix: string): string {
  const stamp = Date.now().toString(36);
  const seq = (localIdSeq++).toString(36);
  return `${prefix}-${stamp}-${seq}`;
}

export function createBlock(kind: NewBlockKind = 'text', text: string = ''): Block {
  const id = makeEntityId('b');
  if (kind === 'divider') {
    return { id, type: 'divider' } as Block;
  }
  return { id, type: kind, text } as Block;
}

export function createEmptyNote(title: string = ''): Note {
  const blocks: Block[] = [createBlock('heading', title), createBlock('text', '')];
  return {
    id: makeEntityId('note'),
    blocks,
  } as Note;
}

export function updateBlockText(blocks: Block[], blockId: string, text: string): Block[] {
  return blocks.map((block) => {
    if (block.id !== blockId || block.type === 'divider') {
      return block;
    }
    return { ...block, text } as Block;
  });
}

export function patchBlockStyle(
  blocks: Block[],
  blockId: string,
  patch: Record<string, unknown>
): Block[] {
  return blocks.map((block) => {
    if (block.id !== blockId) {
      return block;
    }
    return { ...(block as unknown as Record<string, unknown>), ...patch } as unknown as Block;
  });
}

export function insertBlockRelative(
  blocks: Block[],
  anchorBlockId: string | null,
  position: 'above' | 'below',
  newBlock: Block
): Block[] {
  if (blocks.length === 0) {
    return [newBlock];
  }
  const idx = anchorBlockId ? blocks.findIndex((block) => block.id === anchorBlockId) : -1;
  if (idx === -1) {
    return position === 'above' ? [newBlock, ...blocks] : [...blocks, newBlock];
  }
  const insertAt = position === 'above' ? idx : idx + 1;
  return [...blocks.slice(0, insertAt), newBlock, ...blocks.slice(insertAt)];
}

export function removeBlockSafely(blocks: Block[], blockId: string): Block[] {
  const filtered = blocks.filter((block) => block.id !== blockId);
  if (filtered.length > 0) {
    return filtered;
  }
  return [createBlock('text', '')];
}

export function moveBlockByStep(
  blocks: Block[],
  blockId: string,
  direction: 'up' | 'down',
  step: number = 1
): Block[] {
  const index = blocks.findIndex((block) => block.id === blockId);
  if (index === -1) {
    return blocks;
  }
  const safeStep = Math.max(1, Math.floor(step) || 1);
  const delta = direction === 'up' ? -safeStep : safeStep;
  const target = Math.max(0, Math.min(blocks.length - 1, index + delta));
  if (target === index) {
    return blocks;
  }
  const copy = [...blocks];
  const [moved] = copy.splice(index, 1);
  copy.splice(target, 0, moved);
  return copy;
}

export function findJumpTargetIndex(
  blocks: Block[],
  fromIndex: number,
  direction: 'up' | 'down'
): number {
  if (blocks.length === 0) {
    return -1;
  }
  const clamped = Math.max(0, Math.min(blocks.length - 1, fromIndex));
  const delta = direction === 'up' ? -1 : 1;
  for (let i = clamped + delta; i >= 0 && i < blocks.length; i += delta) {
    const t = blocks[i].type;
    if (t === 'heading' || t === 'divider') {
      return i;
    }
  }
  return direction === 'up' ? 0 : blocks.length - 1;
}
