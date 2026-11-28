/*
 * Instructions and output schemas for the research runs. The model only gets
 * web search and web fetch; it never writes files. Everything it returns is
 * validated and merged by update.ts.
 *
 * Two phases:
 *   1. discovery: one broad pass that lists candidate easter eggs (name, where,
 *      source URLs), skipping the ones already known.
 *   2. details: small batches of candidates, researched one by one and written
 *      up with the spoiler-free / spoiler split. Batches run in parallel.
 */
import type { EasterEgg } from '../../src/eggs/types.ts';
import type { Places } from './places.ts';
import { BLOCKED_SITES, GOOD_SITES, HUB_PAGES } from './sources.ts';

const CONTEXT = (today: string) =>
  `You are the researcher behind an open-source companion map for Grand Theft Auto VI (state of Leonida). Today is ${today}. The game came out on November 19, 2026, and players are still discovering its easter eggs.`;

const WHAT_COUNTS = `WHAT COUNTS AS AN EASTER EGG
Easter eggs, secrets and hidden references: nods to films, TV, music, celebrities or earlier Rockstar games; mysteries and cryptids (UFOs, creatures, ghosts); hidden rooms, odd props and unique one-off encounters; developer jokes. Do NOT include ordinary collectibles or activities (meteorites, doubloons, trading cards, cocaine flamingos, stunt jumps, shops, regular side missions or plain story cameos) unless a source describes a specific hidden secret tied to them.`;

const SOURCE_RULES = `SOURCE RULES
- Use WebSearch and WebFetch. Never fetch these sites, they always refuse (403); use their search snippets only as leads and find the same egg on another site: ${BLOCKED_SITES.join(', ')}.
- Other sites may block fetching too: skip them and move on.
- Sites that worked well for single eggs: ${GOOD_SITES.join(', ')}.
- Only use what you read in pages fetched during THIS session. Your own memory predates the release: never add anything from memory, and ignore pre-release trailer theories and speculation.
- Prefer pages published after the release date, community threads with screenshots or video (Reddit r/GTA6 and r/GTA, GTAForums, fandom wikis, YouTube video descriptions) and established outlets.`;

/* ---------------- Phase 1: discovery ---------------- */

export const discoverySchema = {
  type: 'object',
  additionalProperties: false,
  required: ['candidates', 'report'],
  properties: {
    candidates: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['knownId', 'name', 'where', 'sources'],
        properties: {
          knownId: {
            type: ['string', 'null'],
            description: 'id from KNOWN EASTER EGGS when this is one of them (only listed if you found new information), else null',
          },
          name: { type: 'string', description: 'short English name of the easter egg' },
          where: { type: 'string', description: 'where it is, as the sources describe it (one line)' },
          sources: {
            type: 'array',
            minItems: 1,
            items: { type: 'string', description: 'URL of a page you read that describes it' },
          },
        },
      },
    },
    report: { type: 'string', description: 'Short English summary: searches made, sites read, anything notable' },
  },
} as const;

export interface DiscoveryInput {
  today: string;
  existing: EasterEgg[];
  /** Optional theme to dig into this run, e.g. "references to films and TV". */
  focus?: string;
}

function knownList(existing: EasterEgg[]): string {
  if (existing.length === 0) return '(none yet: this is the first run)';
  return existing
    .map((egg) => `- id=${egg.id} | ${egg.name.en} | ${egg.area.at(-1) ?? 'unknown area'} | ${egg.status}`)
    .join('\n');
}

function focusSection(focus?: string): string {
  if (!focus) return '';
  return `
FOCUS FOR THIS RUN
Dig deep into this kind of easter egg: ${focus}.
Spend most of your searches on it, in English and Spanish, with several different phrasings and specific sub-themes, and follow the leads you find (threads, videos, wiki categories). Still report any other new easter egg you come across. Keep it to about 25 searches and 30 pages, then answer.
`;
}

export function buildDiscoveryPrompt({ today, existing, focus }: DiscoveryInput): string {
  return `${CONTEXT(today)}

YOUR JOB (phase 1 of 2: discovery)
Build the most complete list you can of the easter eggs players have found in GTA VI. Another researcher will later verify and write up each one, so here you only need a name, where it is, and the pages that describe it.

${WHAT_COUNTS}

HOW TO SEARCH
- Start with the HUB PAGES below: they list many easter eggs and grow as players find more. Read each one and compare it with KNOWN EASTER EGGS; anything listed there that isn't known is a candidate.
- Then search: make at least 15 different searches and read at least 20 pages from at least 8 different sites in total before answering.
- Mix broad queries ("GTA 6 easter eggs", "GTA VI secrets list", "GTA 6 hidden references", "GTA 6 huevos de pascua", "GTA 6 secretos", "GTA 6 easter eggs reddit") with themed ones (UFO, ghost, cryptid, Bigfoot, movie reference, Red Dead reference, GTA Vice City reference, hidden room, mystery, murder mystery, developer joke) and follow the leads you find.
- List pages and community megathreads are good starting points; open them and note every distinct easter egg.

${SOURCE_RULES}

HUB PAGES
${HUB_PAGES.map((url) => `- ${url}`).join('\n')}
${focusSection(focus)}
KNOWN EASTER EGGS (already in the dataset)
${knownList(existing)}

WHAT TO RETURN
- Every easter egg that is NOT in KNOWN EASTER EGGS, with knownId null.
- A known one only if you found information that contradicts or adds to what the dataset has (for example a different location, or proof that it is fake), with its knownId.
- One entry per easter egg: merge duplicates found under different names.
- sources: the URLs of the pages you read that describe it (best first).`;
}

export interface Candidate {
  knownId: string | null;
  name: string;
  where: string;
  sources: string[];
}

/* ---------------- Phase 2: details ---------------- */

const localized = {
  type: 'object',
  additionalProperties: false,
  required: ['es', 'en'],
  properties: {
    es: { type: 'string', description: 'Spanish (Spain), written in your own words' },
    en: { type: 'string', description: 'English, written in your own words' },
  },
} as const;

export function buildDetailSchema(regionNames: string[]) {
  const region = regionNames.length ? { type: 'string', enum: [...regionNames, 'Unknown'] } : { type: 'string' };
  return {
    type: 'object',
    additionalProperties: false,
    required: ['eggs', 'report'],
    properties: {
      eggs: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: [
            'existingId',
            'key',
            'status',
            'region',
            'placeId',
            'label',
            'start',
            'requirements',
            'name',
            'summary',
            'steps',
            'reward',
            'notes',
            'sources',
          ],
          properties: {
            existingId: {
              type: ['string', 'null'],
              description: 'the knownId given for this candidate, or null for a new one',
            },
            key: {
              type: 'string',
              pattern: '^[a-z0-9]+(-[a-z0-9]+)*$',
              description: 'short English slug, e.g. "radio-tower-nest"',
            },
            status: { type: 'string', enum: ['confirmed', 'unconfirmed', 'debunked'] },
            region: { ...region, description: 'most specific region where the egg STARTS' },
            placeId: {
              type: ['string', 'null'],
              description: 'id from KNOWN PLACES only if the egg starts exactly at that place, else null',
            },
            label: { ...localized, description: 'SPOILER-FREE neutral title' },
            start: { ...localized, description: 'SPOILER-FREE: where to go and what to look for to begin' },
            requirements: {
              type: 'array',
              description: 'SPOILER-FREE conditions to trigger it (empty if none known)',
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['kind', 'text'],
                properties: {
                  kind: { type: 'string', enum: ['time', 'weather', 'story', 'character', 'item', 'other'] },
                  text: localized,
                },
              },
            },
            name: { ...localized, description: 'SPOILER: the real name of the easter egg' },
            summary: { ...localized, description: 'SPOILER: what it is and what it references, 1-3 sentences' },
            steps: { type: 'array', items: localized, description: 'SPOILER: how to complete it, in order' },
            reward: { anyOf: [localized, { type: 'null' }], description: 'SPOILER: reward or outcome, if any' },
            notes: {
              anyOf: [localized, { type: 'null' }],
              description: 'SPOILER: disagreements between sources, alternate spots, caveats',
            },
            sources: {
              type: 'array',
              minItems: 1,
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['url', 'title', 'site'],
                properties: {
                  url: { type: 'string' },
                  title: { type: 'string' },
                  site: { type: 'string', description: 'publisher or site name, e.g. "GameSpot"' },
                },
              },
            },
          },
        },
      },
      report: { type: 'string', description: 'Short English summary of what you searched and read' },
    },
  } as const;
}

function placesList(places: Places | null): string {
  if (!places) return '(not available this run: always use placeId null)';
  return places.places.map((place) => `${place.id} ${place.name} [${place.category}] @${place.region ?? '?'}`).join('\n');
}

function regionsList(places: Places | null): string {
  if (!places) return '(not available: use "Unknown")';
  return places.regions.map((region) => region.path.join(' > ')).join('\n');
}

/**
 * The shared part comes first and is identical for every batch of a run, so
 * the batches running in parallel can reuse the prompt cache.
 */
export function buildDetailPrompt(today: string, places: Places | null, batch: string): string {
  return `${CONTEXT(today)}

YOUR JOB (phase 2 of 2: verify and write up)
You get a short list of candidate easter eggs found by a first research pass. For EACH candidate, research it properly and return one clean, verified record: where it starts and what is needed to trigger it (spoiler-free), and separately what it is and how to complete it (spoilers).

${WHAT_COUNTS}

HOW TO RESEARCH EACH CANDIDATE
- Work through the candidates one at a time. For EACH one: read its source pages, then run at least one WebSearch specific to it (its name plus "GTA 6", "location", "how to", "reddit") and read at least one more independent page about it when one exists. A candidate checked against a single site cannot be "confirmed".
- Pin down the exact starting point: region, nearby roads, landmarks, building, floor; and the conditions: time of day, weather, story progress, which character (Jason or Lucia), items.
- status "confirmed": two or more independent sources agree, or one source with clear screenshots or video. "unconfirmed": a single source, or sources that disagree. "debunked": shown to be fake, a mod, or pre-release speculation.
- When sources disagree on the location, use the best-supported one for region/start and explain the alternatives in notes.
- If a candidate turns out not to be an easter egg (see WHAT COUNTS) or you cannot find any page about it, leave it out.
- A candidate with a knownId is already in the dataset: return a full, corrected record with existingId set to that knownId.

${SOURCE_RULES}
- Write everything in your own words; never copy sentences from the sources. Spanish is Spain Spanish ("coche", "móvil", "ordenador"); keep proper names (places, streets, characters, brands, missions) exactly as in the game.

SPOILER RULES (most important)
The app shows label, start and requirements to players who do NOT want to know what the easter egg is. Those three fields must get them to the right spot and let them start it, while revealing nothing about what they will find.
- label: short and neutral, built from the place and a neutral noun, e.g. "Secreto en lo alto de la antena" / "Secret at the top of the mast", "Una visita nocturna en Kelly County" / "A night-time visit in Kelly County". Never name or hint at the creature, character, film, object, shape, sound or reward ("a growl", "a brick block", "a fumigated house" are hints too).
- start: where to go and what to interact with, phrased neutrally ("go round the back of the warehouse and open the side door", not "find the mermaid tank").
- requirements: time of day, weather, story progress ("after the mission X" is fine), required character, items or tools. Neutral wording only.
- name, summary, steps, reward and notes may contain spoilers: they stay hidden until the player asks.

LOCATION
- region: the most specific region from KNOWN REGIONS where the egg STARTS (use the last part of a line, e.g. "Downtown"). Use "Unknown" only when no source says where it is.
- placeId: set it only when the egg starts exactly at one of KNOWN PLACES (the same named landmark, building or object). Otherwise null. Never guess.

KNOWN REGIONS (county > area > sub-area)
${regionsList(places)}

KNOWN PLACES (id name [category] @region)
${placesList(places)}

CANDIDATES TO RESEARCH
${batch}

Finish by returning the structured output with one record per candidate you could verify.`;
}

/** The batch section of a detail prompt. */
export function describeBatch(candidates: Candidate[], existing: Map<string, EasterEgg>): string {
  return candidates
    .map((candidate, index) => {
      const lines = [`${index + 1}. ${candidate.name}`, `   where: ${candidate.where}`];
      lines.push(`   knownId: ${candidate.knownId ?? 'null'}`);
      const known = candidate.knownId ? existing.get(candidate.knownId) : undefined;
      if (known) {
        lines.push(`   current record: status ${known.status}; region ${known.area.at(-1) ?? 'Unknown'}`);
        lines.push(`   current start (en): ${known.start.en}`);
      }
      lines.push(`   sources: ${candidate.sources.join(' ')}`);
      return lines.join('\n');
    })
    .join('\n');
}
