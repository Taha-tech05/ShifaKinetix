/** Runtime consumer of ZD-MAP. A malformed or stale map disables description typing. */
import mapFile from '../../../shared/description_phrase_map.json';
import phrasesFile from '../../../shared/red_flag_phrases.json';
import { bankFor } from '../gate/evaluate';

interface MapTarget { questionId?: string; value?: unknown; unmapped?: boolean; note?: string }
interface PhraseMap {
  schemaVersion: number;
  label: string;
  universalTopics: string[];
  topics: Record<string, { phraseEntryIds: string[] }>;
  regions: Record<string, { screening: string; map: Record<string, MapTarget> }>;
}
const MAP = mapFile as unknown as PhraseMap;
const ENTRIES = (phrasesFile as unknown as { entries: { id: string; questionId: string; value: unknown }[] }).entries;

function valid(): boolean {
  try {
    if (MAP.schemaVersion !== 1 || MAP.label !== 'draft, awaiting clinician review'
      || !Array.isArray(MAP.universalTopics) || !MAP.topics || !MAP.regions) return false;
    const ids = Object.keys(MAP.topics).flatMap((topic) => MAP.topics[topic]?.phraseEntryIds ?? []);
    if (ids.length !== ENTRIES.length || new Set(ids).size !== ids.length
      || [...ids].sort().join('|') !== ENTRIES.map((e) => e.id).sort().join('|')) return false;
    for (const [region, value] of Object.entries(MAP.regions)) {
      const bank = bankFor(region);
      if (!bank || !value || !value.map || !MAP.universalTopics.every((t) => t in value.map)) return false;
      for (const [topic, target] of Object.entries(value.map)) {
        if (!(topic in MAP.topics) || !target) return false;
        if (target.unmapped === true) { if (!target.note) return false; continue; }
        const question = bank.questions.find((q) => q.questionId === target.questionId) as
          (undefined | { dangerAnswers?: unknown[]; prefillFrom?: unknown });
        if (!question || question.prefillFrom || !question.dangerAnswers?.some((v) => v === target.value)) return false;
        for (const entryId of MAP.topics[topic].phraseEntryIds) {
          const entry = ENTRIES.find((e) => e.id === entryId);
          if (entry && (entry.questionId !== target.questionId || entry.value !== target.value)) return false;
        }
      }
    }
    return true;
  } catch { return false; }
}

const READY = valid();
const TOPIC_BY_ENTRY = new Map<string, string>();
for (const [topic, value] of Object.entries(MAP.topics ?? {})) for (const id of value.phraseEntryIds ?? []) TOPIC_BY_ENTRY.set(id, topic);

export function descriptionMapReady(region: string): boolean { return READY && !!MAP.regions[region]; }
export function descriptionCoverage(region: string): 'universal_only' | 'universal_and_region' | null {
  if (!descriptionMapReady(region)) return null;
  return MAP.regions[region].screening === 'universal_and_region' ? 'universal_and_region' : 'universal_only';
}

/** Resolve detector hits through the region-specific authored map. A bad/missing mapping is unresolved, never silently dropped. */
export function mapDescriptionHits(region: string, hits: readonly { entryId: string; questionId: string; value: unknown }[])
  : { checked: true; questionIds: string[]; unmappedTopicIds: string[] } | { checked: false; questionIds: []; unmappedTopicIds: [] } {
  if (!descriptionMapReady(region)) return { checked: false, questionIds: [], unmappedTopicIds: [] };
  const questions = new Set<string>(), topics = new Set<string>();
  for (const hit of hits) {
    const topic = TOPIC_BY_ENTRY.get(hit.entryId);
    const target = topic && MAP.regions[region].map[topic];
    if (!topic || !target || target.unmapped === true) { if (topic) topics.add(topic); else return { checked: false, questionIds: [], unmappedTopicIds: [] }; continue; }
    if (target.questionId !== hit.questionId || target.value !== hit.value) return { checked: false, questionIds: [], unmappedTopicIds: [] };
    questions.add(target.questionId!);
  }
  return { checked: true, questionIds: [...questions], unmappedTopicIds: [...topics] };
}
