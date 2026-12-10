import { TOPICS_PART_1 } from './part1.js';
import { TOPICS_PART_2 } from './part2.js';
import { TOPICS_PART_3 } from './part3.js';
import type { Topic } from '../../types.js';

export const ALL_TOPICS: Topic[] = [...TOPICS_PART_1, ...TOPICS_PART_2, ...TOPICS_PART_3];

export function getTopicById(id: string): Topic | undefined {
  return ALL_TOPICS.find((t) => t.id === id);
}
