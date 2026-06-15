import { builtInSetFiles } from "./config.js";
import { parseSetCsv } from "./csv.js";

export function createSession() {
  return {
    answered: 0,
    correct: 0,
    streak: 0,
    mastery: {},
    misses: {},
  };
}

export function hydrateSet(set) {
  return {
    ...set,
    description: set.description || "",
    cards: normalizeCards(set.cards),
  };
}

function normalizeCards(cards) {
  return cards
    .map((card, index) => {
      const term = Array.isArray(card) ? card[0] : card.term || card.question;
      const options = Array.isArray(card)
        ? []
        : (card.options || []).map((option) => ({
            key: String(option.key || "").trim().toLowerCase(),
            definition: String(option.definition || option.text || "").trim(),
          }));
      const correct = Array.isArray(card) ? "" : String(card.correct || "").trim().toLowerCase();
      const correctOption = options.find((option) => option.key === correct);
      const definition = Array.isArray(card) ? card[1] : card.definition || correctOption?.definition;
      const timeLimit = Number(card.timeLimit || card.time_limit);

      return {
        id: `${index}-${String(term).toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, "-") || "card"}`,
        term: String(term || "").trim(),
        definition: String(definition || "").trim(),
        options,
        correct,
        timeLimit: Number.isFinite(timeLimit) && timeLimit > 0 ? timeLimit : null,
      };
    })
    .filter((card) => card.term && card.definition);
}

export async function loadBuiltInSets() {
  const loadedSets = await Promise.all(builtInSetFiles.map(loadBuiltInSet));
  return loadedSets.map(hydrateSet);
}

async function loadBuiltInSet(set) {
  const response = await fetch(set.path);
  if (!response.ok) throw new Error(`Could not load ${set.path}`);
  const parsedSet = parseSetCsv(await response.text());
  return {
    ...set,
    title: parsedSet.title || set.title,
    description: parsedSet.description || set.description,
    source: "Example",
    cards: parsedSet.cards,
  };
}

