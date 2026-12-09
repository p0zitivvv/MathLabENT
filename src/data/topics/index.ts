import { TOPICS_PART_1 } from './part1';
import { TOPICS_PART_2 } from './part2';
import { TOPICS_PART_3 } from './part3';
import type { SectionId, Topic } from '../../types/math';

export const ALL_TOPICS: Topic[] = [...TOPICS_PART_1, ...TOPICS_PART_2, ...TOPICS_PART_3];

export function getTopicById(id: string): Topic | undefined {
  return ALL_TOPICS.find((t) => t.id === id);
}

export function getTopicsBySection(sectionId: SectionId): Topic[] {
  return ALL_TOPICS.filter((t) => t.sectionId === sectionId).sort((a, b) => a.order - b.order);
}

export function searchTopics(query: string): Topic[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return ALL_TOPICS.filter((t) => {
    if (t.title.toLowerCase().includes(q) || t.subtitle.toLowerCase().includes(q)) return true;
    if (t.formulas.some((f) => f.title.toLowerCase().includes(q) || f.latex.toLowerCase().includes(q))) {
      return true;
    }
    if (t.theory.some((p) => p.toLowerCase().includes(q))) return true;
    return false;
  });
}
