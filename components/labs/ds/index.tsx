'use client';
import type { LabId } from '@/lib/lesson-types';
import { RecursionLab } from './RecursionLab';
import { StackQueueLab, DynArrayLab } from './LinearLabs';
import { LinkedListLab } from './ListLab';
import { TreeLab, HeapLab } from './TreeLabs';
import { ComplexityLab } from './ComplexityLab';
import { HashTableLab, TrieLab, BitsetLab } from './HashLabs';
import { GraphLab, UnionFindLab } from './GraphLabs';

// Module 7 labs (recursion and data structures).
export const DS_LABS: Partial<Record<LabId, React.ComponentType<any>>> = {
  recursion: RecursionLab, complexity: ComplexityLab, dynarray: DynArrayLab, linkedlist: LinkedListLab, stackqueue: StackQueueLab, hashtable: HashTableLab,
  tree: TreeLab, heap: HeapLab, trie: TrieLab, graph: GraphLab, unionfind: UnionFindLab, bitset: BitsetLab,
};
