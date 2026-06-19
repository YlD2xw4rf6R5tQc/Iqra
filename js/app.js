import { answerColors, masteryLevels, masteryTarget, wrongDelayMs } from "./config.js";
import { createSession, hydrateSet, loadBuiltInSets } from "./data.js";
import { parseSetCsv, readCsvFile } from "./csv.js";
import { escapeHtml, hasArabic, renderRichInline, renderRichText } from "./rich-text.js";
import { clearFireworks, fadeFireworks, launchFireworks } from "./effects.js";

const sounds = {
  correct: new Audio("audio/correct.wav"),
  wrong: new Audio("audio/wrong.wav"),
};
const settings = {
  soundEnabled: true,
  soundVolume: 0.8,
  largeText: false,
};

const els = {
  app: document.querySelector("#app"),
  nav: document.querySelector("#app-nav"),
  brandLink: document.querySelector("#brand-link"),
  navDiscover: document.querySelector("#nav-discover"),
  navCreate: document.querySelector("#nav-create"),
};

let sets = [];
let page = "discover";
let selectedSetId = null;
let mode = "study";
let queue = [];
let currentCard = null;
let locked = false;
let canAdvance = false;
let completed = false;
let wrongTimer = null;
let session = createSession();

function renderLoading() {
  els.app.className = "page";
  els.app.innerHTML = `
    <section class="page-heading">
      <div>
        <p class="eyebrow">Loading</p>
        <h1>Loading sets.</h1>
      </div>
    </section>
  `;
}

function renderLoadError(error) {
  els.app.className = "page";
  els.app.innerHTML = `
    <section class="page-heading">
      <div>
        <p class="eyebrow">Error</p>
        <h1>Could not load sets.</h1>
        <p>${escapeHtml(error.message || "Check the local server and try again.")}</p>
      </div>
    </section>
  `;
}

function route(nextPage, setId = selectedSetId) {
  page = nextPage;
  if (setId) selectedSetId = setId;
  clearWrongDelay();
  clearFireworks();
  document.body.classList.toggle("study-locked", page === "study");
  window.scrollTo(0, 0);
  updateNav();

  if (page === "discover") renderDiscover();
  if (page === "create") renderCreate();
  if (page === "set") renderSetDetail();
  if (page === "study") renderStudyIntro();
}

function updateNav() {
  const studying = page === "study";
  els.nav.classList.toggle("hidden", studying);
  els.navDiscover.classList.toggle("active", page === "discover" || page === "set");
  els.navCreate.classList.toggle("active", page === "create");
}

function renderDiscover() {
  els.app.className = "page";
  els.app.innerHTML = `
    <section class="page-heading">
      <div>
        <p class="eyebrow">Discover</p>
        <h1>Find a set to study.</h1>
      </div>
      <button class="primary-button" type="button" data-action="create">Create set</button>
    </section>
    <section class="set-grid">
      ${sets.map(renderSetCard).join("")}
    </section>
  `;

  els.app.querySelector("[data-action='create']").addEventListener("click", () => route("create"));
  els.app.querySelectorAll("[data-set-id]").forEach((button) => {
    button.addEventListener("click", () => route("set", button.dataset.setId));
  });
}

function renderSetCard(set) {
  const type = getSetType(set);
  return `
    <button class="set-card" type="button" data-set-id="${escapeHtml(set.id)}">
      <span class="set-card-tags">
        <span class="set-source">${escapeHtml(set.source)}</span>
        ${renderSetTypePill(type)}
      </span>
      <strong>${escapeHtml(set.title)}</strong>
      <span class="rich-text">${renderRichInline(set.description || "No description yet.")}</span>
      <small>${set.cards.length} terms</small>
    </button>
  `;
}

function getSetType(set) {
  const isQuizSet = set.cards.length > 0 && set.cards.every((card) => {
    const optionCount = card.options?.length || 0;
    return optionCount >= 2 && optionCount <= 4;
  });
  return isQuizSet ? "set" : "flash-card";
}

function renderSetTypePill(type) {
  const label = type === "set" ? "Set" : "Flash Card";
  return `<span class="set-type-pill ${type}">${label}</span>`;
}

function renderCreate() {
  els.app.className = "page";
  els.app.innerHTML = `
    <section class="page-heading">
      <div>
        <p class="eyebrow">Create</p>
        <h1>Build or import a set.</h1>
      </div>
    </section>

    <form id="create-form" class="create-layout">
      <section class="form-panel">
        <label>
          <span>Set name</span>
          <input id="set-title" type="text" placeholder="Example: Unit 3 Vocabulary" required />
        </label>
        <label>
          <span>Brief description</span>
          <textarea id="set-description" rows="3" placeholder="What should this set help you practice?"></textarea>
        </label>
        <div class="import-strip">
          <label class="file-picker">
            <input id="create-csv" type="file" accept=".csv,text/csv" />
            <span>Import CSV</span>
          </label>
          <p id="create-status">CSV should start with <code>set_title</code> and <code>set_description</code>, then <code>question,a,b,c,d,correct,time_limit.</code> For now you can't import from other platforms, sorreeeyyy!!!</p>
        </div>
      </section>

      <section class="terms-panel">
        <div class="section-title">
          <h2>Terms</h2>
          <button id="add-row" class="secondary-button" type="button">Add row</button>
        </div>
        <div id="term-rows" class="term-rows"></div>
        <button class="primary-button full" type="submit">Save set</button>
      </section>
    </form>
  `;

  const rows = els.app.querySelector("#term-rows");
  const status = els.app.querySelector("#create-status");
  let importedCards = null;
  for (let i = 0; i < 4; i += 1) addCreateRow(rows);

  els.app.querySelector("#add-row").addEventListener("click", () => addCreateRow(rows));
  els.app.querySelector("#create-csv").addEventListener("change", async (event) => {
    const [file] = event.target.files;
    if (!file) return;
    const parsedSet = parseSetCsv(await readCsvFile(file));
    const cards = parsedSet.cards;
    if (cards.length < 2) {
      status.textContent = "Import needs at least two complete rows.";
      return;
    }
    rows.innerHTML = "";
    importedCards = cards;
    cards.forEach((card) => addCreateRow(rows, card.term || card[0], card.definition || card[1]));
    if (!els.app.querySelector("#set-title").value.trim()) {
      els.app.querySelector("#set-title").value = parsedSet.title || file.name.replace(/\.csv$/i, "");
    }
    if (parsedSet.description && !els.app.querySelector("#set-description").value.trim()) {
      els.app.querySelector("#set-description").value = parsedSet.description;
    }
    status.textContent = `Imported ${cards.length} terms.`;
  });

  els.app.querySelector("#create-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const title = els.app.querySelector("#set-title").value.trim();
    const description = els.app.querySelector("#set-description").value.trim();
    const rowCards = [...els.app.querySelectorAll(".term-row")]
      .map((row) => [
        row.querySelector("[data-field='term']").value.trim(),
        row.querySelector("[data-field='definition']").value.trim(),
      ])
      .filter(([term, definition]) => term && definition);
    const cards = importedCardsMatchRows(importedCards, rowCards) ? importedCards : rowCards;

    if (cards.length < 2) {
      status.textContent = "Add at least two complete terms before saving.";
      return;
    }

    const set = hydrateSet({
      id: `custom-${Date.now()}`,
      title,
      description,
      source: "Created",
      cards,
    });
    sets = [set, ...sets];
    route("set", set.id);
  });
}

function importedCardsMatchRows(importedCards, rowCards) {
  return (
    importedCards?.length === rowCards.length &&
    importedCards.every((card, index) => {
      const [term, definition] = rowCards[index];
      return (card.term || card[0]) === term && (card.definition || card[1]) === definition;
    })
  );
}

function addCreateRow(container, term = "", definition = "") {
  const row = document.createElement("div");
  row.className = "term-row";
  row.innerHTML = `
    <textarea data-field="term" rows="2" placeholder="Term or question">${escapeHtml(term)}</textarea>
    <textarea data-field="definition" rows="2" placeholder="Definition or answer">${escapeHtml(definition)}</textarea>
    <button type="button" aria-label="Remove row">x</button>
    <div class="term-row-preview">
      <div class="rich-text" data-preview="term"></div>
      <div class="rich-text" data-preview="definition"></div>
    </div>
  `;
  row.querySelectorAll("textarea").forEach((textarea) => {
    textarea.addEventListener("input", () => updateCreateRowPreview(row));
  });
  row.querySelector("button").addEventListener("click", () => row.remove());
  container.appendChild(row);
  updateCreateRowPreview(row);
}

function updateCreateRowPreview(row) {
  const term = row.querySelector("[data-field='term']").value.trim();
  const definition = row.querySelector("[data-field='definition']").value.trim();
  row.querySelector("[data-preview='term']").innerHTML = term ? renderRichText(term) : "";
  row.querySelector("[data-preview='definition']").innerHTML = definition ? renderRichText(definition) : "";
  row.querySelector("[data-preview='term']").classList.toggle("arabic-text", hasArabic(term));
  row.querySelector("[data-preview='definition']").classList.toggle("arabic-text", hasArabic(definition));
}

function renderSetDetail() {
  const set = getSelectedSet();
  if (!set) return route("discover");
  const type = getSetType(set);
  els.app.className = "page";
  els.app.innerHTML = `
    <section class="set-detail-hero">
      <button class="text-button" type="button" data-action="back">Back to Discover</button>
      <div class="set-detail-main">
        <span class="set-card-tags">
          <span class="set-source">${escapeHtml(set.source)}</span>
          ${renderSetTypePill(type)}
        </span>
        <h1>${escapeHtml(set.title)}</h1>
        <p class="rich-text">${renderRichInline(set.description || "No description yet.")}</p>
        <div class="detail-actions">
          <div class="mode-control" role="group" aria-label="Study mode">
            <button class="mode-button ${mode === "study" ? "active" : ""}" type="button" data-mode="study">Study</button>
            <button class="mode-button ${mode === "mastery" ? "active" : ""}" type="button" data-mode="mastery">Mastery</button>
          </div>
          <button class="primary-button" type="button" data-action="start">Start studying</button>
        </div>
      </div>
      <aside class="detail-stats">
        <strong>${set.cards.length}</strong>
        <span>terms</span>
      </aside>
    </section>
    <section class="terms-preview">
      <div class="section-title">
        <h2>Terms in this set</h2>
      </div>
      ${set.cards
        .map(
          (card) => `
            <div class="preview-row">
              <strong class="rich-text ${hasArabic(card.term) ? "arabic-text" : ""}">${renderRichText(card.term)}</strong>
              <span class="rich-text ${hasArabic(card.definition) ? "arabic-text" : ""}">${renderRichText(card.definition)}</span>
            </div>
          `,
        )
        .join("")}
    </section>
  `;

  els.app.querySelector("[data-action='back']").addEventListener("click", () => route("discover"));
  els.app.querySelector("[data-action='start']").addEventListener("click", startStudy);
  els.app.querySelectorAll("[data-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      mode = button.dataset.mode;
      renderSetDetail();
    });
  });
}

function startStudy() {
  const set = getSelectedSet();
  if (!set) return;
  session = createSession();
  queue = shuffle([...set.cards]);
  currentCard = null;
  canAdvance = false;
  completed = false;
  route("study", set.id);
  askNext();
}

function renderStudyIntro() {
  const set = getSelectedSet();
  if (!set) return route("discover");
  els.app.className = "study-page";
  els.app.innerHTML = `
    <section class="game-shell">
      <header class="game-topbar">
        <button class="icon-button" type="button" data-action="sound" aria-label="Toggle sound"><i class="fa-solid fa-volume-high"></i></button>
        <div class="game-score">
          <span id="game-mode">${mode === "mastery" ? "Mastery" : "Study"}</span>
          <strong>Correct: <span id="correct-count">0</span></strong>
          <button class="icon-button" type="button" data-action="finish" aria-label="Finish"><i class="fa-solid fa-flag-checkered"></i></button>
          <button class="icon-button" type="button" data-action="settings" aria-label="Settings"><i class="fa-solid fa-gear"></i></button>
        </div>
      </header>
      <div id="wrong-banner" class="wrong-banner" aria-live="polite">
        <strong>Incorrect</strong>
        <span id="wrong-banner-text"></span>
      </div>
      <div class="game-meta">
        <span id="wait-pill" class="wait-pill hidden">Wait</span>
        <button id="mastery-control" class="mastery-control" type="button" aria-haspopup="dialog" aria-controls="mastery-modal" aria-expanded="false">
          <span id="mastery-pill" class="wait-pill">Unknown</span>
          <span
            id="mastery-ring"
            class="mastery-ring"
            role="progressbar"
            aria-label="Set mastery progress"
            aria-valuemin="0"
            aria-valuemax="${set.cards.length * masteryTarget}"
            aria-valuenow="0"
          >
            <span id="mastery-ring-text">0%</span>
          </span>
        </button>
      </div>
      <main class="game-board">
        <div id="question-text" class="game-question rich-text"></div>
        <div id="game-answers" class="game-answers"></div>
      </main>
      <div id="mastery-modal" class="mastery-modal hidden" role="dialog" aria-modal="true" aria-labelledby="mastery-modal-title">
        <div class="mastery-modal-panel">
          <div class="mastery-modal-top">
            <div>
              <p class="eyebrow">Mastery</p>
              <h2 id="mastery-modal-title">Set progress</h2>
            </div>
            <button class="icon-button modal-close" type="button" data-action="close-mastery" aria-label="Close"><i class="fa-solid fa-xmark"></i></button>
          </div>
          <div id="mastery-modal-body"></div>
        </div>
      </div>
      <div id="settings-modal" class="mastery-modal hidden" role="dialog" aria-modal="true" aria-labelledby="settings-modal-title">
        <div class="mastery-modal-panel settings-modal-panel">
          <div class="mastery-modal-top">
            <div>
              <p class="eyebrow">Settings</p>
              <h2 id="settings-modal-title">Study settings</h2>
            </div>
            <button class="icon-button modal-close" type="button" data-action="close-settings" aria-label="Close"><i class="fa-solid fa-xmark"></i></button>
          </div>
          <div class="settings-list">
            <label class="setting-row">
              <span>Sound Volume</span>
              <input id="sound-volume" type="range" min="0" max="100" value="${Math.round(settings.soundVolume * 100)}" />
            </label>
            <label class="setting-toggle">
              <input id="large-text-toggle" type="checkbox" ${settings.largeText ? "checked" : ""} />
              <span>Bigger font size</span>
            </label>
          </div>
        </div>
      </div>
    </section>
  `;

  els.app.querySelector("[data-action='finish']").addEventListener("click", () => route("set", selectedSetId));
  els.app.querySelector("[data-action='sound']").addEventListener("click", toggleSound);
  els.app.querySelector("[data-action='settings']").addEventListener("click", openSettingsModal);
  els.app.querySelector("#mastery-control").addEventListener("click", openMasteryModal);
  els.app.querySelector("[data-action='close-mastery']").addEventListener("click", closeMasteryModal);
  els.app.querySelector("#mastery-modal").addEventListener("click", (event) => {
    if (event.target.id === "mastery-modal") closeMasteryModal();
  });
  els.app.querySelector("[data-action='close-settings']").addEventListener("click", closeSettingsModal);
  els.app.querySelector("#settings-modal").addEventListener("click", (event) => {
    if (event.target.id === "settings-modal") closeSettingsModal();
  });
  els.app.querySelector("#sound-volume").addEventListener("input", (event) => {
    settings.soundVolume = Number(event.target.value) / 100;
    updateAudioVolume();
  });
  els.app.querySelector("#large-text-toggle").addEventListener("change", (event) => {
    settings.largeText = event.target.checked;
    applyStudySettings();
  });
  els.app.querySelector(".game-board").addEventListener("click", (event) => {
    if (event.target.closest(".game-answer")) return;
    if (canAdvance && !completed) askNext();
  });
  updateSoundButton();
  updateAudioVolume();
  applyStudySettings();
}

function askNext() {
  const set = getSelectedSet();
  if (!set || locked) return;

  fadeFireworks();
  setStudyFeedback();

  if (mode === "mastery" && isSetMastered()) {
    showComplete();
    return;
  }

  currentCard = pickNextCard(set);
  if (!currentCard) {
    showComplete();
    return;
  }

  canAdvance = false;
  completed = false;
  const answers = buildAnswers(set, currentCard);
  const questionText = els.app.querySelector("#question-text");
  questionText.innerHTML = renderRichText(currentCard.term);
  questionText.classList.toggle("arabic-text", hasArabic(currentCard.term));
  const answerGrid = els.app.querySelector("#game-answers");
  answerGrid.innerHTML = "";
  answers.forEach((answer, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `game-answer ${answerColors[index]}`;
    button.dataset.index = String(index + 1);
    button.dataset.cardId = answer.id;
    button.dataset.correct = answer.isCorrect ? "true" : "false";
    button.innerHTML = `
      <span class="answer-key">${index + 1}</span>
      <span class="rich-text ${hasArabic(answer.definition) ? "arabic-text" : ""}">${renderRichText(answer.definition)}</span>
    `;
    button.addEventListener("click", () => submitAnswer(button, answer));
    answerGrid.appendChild(button);
  });

  hideWrongBanner();
  updateStudyStats();
}

function pickNextCard(set) {
  if (mode === "mastery") {
    const unfinished = set.cards.filter((card) => getMastery(card.id) < masteryTarget);
    if (!unfinished.length) return null;
    return pickWeightedMasteryCard(unfinished);
  }
  return queue.shift() || null;
}

function pickWeightedMasteryCard(cards) {
  const weighted = cards.map((card) => ({
    card,
    weight: getMasteryWeight(card),
  }));
  const totalWeight = weighted.reduce((total, item) => total + item.weight, 0);
  let cursor = Math.random() * totalWeight;
  for (const item of weighted) {
    cursor -= item.weight;
    if (cursor <= 0) return item.card;
  }
  return weighted[weighted.length - 1].card;
}

function getMasteryWeight(card) {
  const level = getMastery(card.id);
  const misses = getMisses(card.id);
  const levelPressure = masteryTarget - level + 1;
  return Math.max(1, levelPressure * levelPressure + misses * levelPressure);
}

function buildAnswers(set, card) {
  if (card.options?.length) {
    return card.options.map((option) => ({
      id: `${card.id}-${option.key}`,
      definition: option.definition,
      isCorrect: option.key === card.correct,
    }));
  }

  const distractors = shuffle(set.cards.filter((candidate) => candidate.id !== card.id)).slice(0, 3);
  return shuffle([card, ...distractors].map((answer) => ({
    id: answer.id,
    definition: answer.definition,
    isCorrect: answer.id === card.id,
  })));
}

function submitAnswer(button, answer) {
  if (locked || !currentCard) return;

  const isCorrect = answer.isCorrect ?? answer.id === currentCard.id;
  button.classList.add("pressed");
  applyAnswerFeedback(button, isCorrect);

  session.answered += 1;
  if (isCorrect) {
    session.correct += 1;
    session.streak += 1;
    setMastery(currentCard.id, Math.min(masteryTarget, getMastery(currentCard.id) + 1));
    setMisses(currentCard.id, Math.max(0, getMisses(currentCard.id) - 1));
    setStudyFeedback("correct");
    playStudySound("correct");
    launchFireworks();
    canAdvance = true;
  } else {
    session.streak = 0;
    setMastery(currentCard.id, Math.max(0, getMastery(currentCard.id) - 1));
    setMisses(currentCard.id, getMisses(currentCard.id) + 1);
    setStudyFeedback("wrong");
    playStudySound("wrong");
    showWrongBanner(currentCard.definition);
    startWrongDelay();
  }

  updateStudyStats();
}

function applyAnswerFeedback(selectedButton, isCorrect) {
  const buttons = [...els.app.querySelectorAll(".game-answer")];
  buttons.forEach((answerButton) => {
    const key = answerButton.querySelector(".answer-key");
    const isCorrectAnswer = answerButton.dataset.correct === "true" || answerButton.dataset.cardId === currentCard.id;
    answerButton.disabled = true;

    if (isCorrectAnswer) {
      answerButton.classList.add("correct");
      if (key) key.innerHTML = '<i class="fa-solid fa-check"></i>';
    } else if (answerButton === selectedButton && !isCorrect) {
      answerButton.classList.add("wrong");
      if (key) key.innerHTML = '<i class="fa-solid fa-xmark"></i>';
    } else {
      answerButton.classList.add("muted");
      if (key) key.innerHTML = '<i class="fa-solid fa-xmark"></i>';
    }
  });
}

function setStudyFeedback(state = "") {
  const topbar = els.app.querySelector(".game-topbar");
  if (!topbar) return;
  topbar.classList.toggle("correct", state === "correct");
  topbar.classList.toggle("wrong", state === "wrong");
}

function startWrongDelay() {
  clearWrongDelay();
  locked = true;
  let seconds = wrongDelayMs / 1000;
  canAdvance = false;
  els.app.querySelector("#wait-pill").classList.remove("hidden");
  showWrongBanner(currentCard.definition, seconds);

  wrongTimer = window.setInterval(() => {
    seconds -= 1;
    if (seconds > 0) {
      showWrongBanner(currentCard.definition, seconds);
      return;
    }
    clearWrongDelay();
    showWrongBanner(currentCard.definition, 0);
    canAdvance = true;
  }, 1000);
}

function showComplete() {
  const set = getSelectedSet();
  const mastered = countMastered(set);
  completed = true;
  canAdvance = false;
  els.app.querySelector("#question-text").textContent = mode === "mastery" ? "Set mastered" : "Round complete";
  els.app.querySelector("#game-answers").innerHTML = `
    <button class="game-answer orange" type="button" data-action="again">Study again</button>
    <button class="game-answer blue" type="button" data-action="set">Back to set</button>
  `;
  els.app.querySelector("[data-action='again']").addEventListener("click", startStudy);
  els.app.querySelector("[data-action='set']").addEventListener("click", () => route("set", selectedSetId));
  updateStudyStats();
}

function updateStudyStats() {
  const set = getSelectedSet();
  const correctCount = els.app.querySelector("#correct-count");
  const masteryPill = els.app.querySelector("#mastery-pill");
  const masteryRing = els.app.querySelector("#mastery-ring");
  const masteryRingText = els.app.querySelector("#mastery-ring-text");
  if (correctCount) correctCount.textContent = session.correct;
  if (masteryPill && currentCard && !completed) {
    masteryPill.textContent = getMasteryLevel(currentCard.id);
    masteryPill.className = `wait-pill mastery-${getMastery(currentCard.id)}`;
  } else if (masteryPill && set) {
    masteryPill.textContent = `${countMastered(set)}/${set.cards.length} mastered`;
  }
  if (masteryRing && masteryRingText && set) {
    const progress = getOverallMasteryProgress(set);
    masteryRing.style.setProperty("--segments", getMasteryChartGradient(set));
    masteryRing.setAttribute("aria-valuemax", String(set.cards.length * masteryTarget));
    masteryRing.setAttribute("aria-valuenow", String(getTotalMasteryPoints(set)));
    masteryRingText.textContent = `${Math.round(progress * 100)}%`;
  }
  if (els.app.querySelector("#mastery-modal:not(.hidden)")) {
    updateMasteryModal();
  }
}

function openMasteryModal() {
  const modal = els.app.querySelector("#mastery-modal");
  if (!modal) return;
  updateMasteryModal();
  modal.classList.remove("hidden");
  els.app.querySelector("#mastery-control")?.setAttribute("aria-expanded", "true");
}

function closeMasteryModal() {
  const modal = els.app.querySelector("#mastery-modal");
  if (modal) modal.classList.add("hidden");
  els.app.querySelector("#mastery-control")?.setAttribute("aria-expanded", "false");
}

function openSettingsModal() {
  const modal = els.app.querySelector("#settings-modal");
  if (!modal) return;
  modal.classList.remove("hidden");
}

function closeSettingsModal() {
  const modal = els.app.querySelector("#settings-modal");
  if (modal) modal.classList.add("hidden");
}

function toggleSound() {
  settings.soundEnabled = !settings.soundEnabled;
  updateSoundButton();
}

function updateSoundButton() {
  const button = els.app.querySelector("[data-action='sound']");
  if (!button) return;
  button.innerHTML = settings.soundEnabled
    ? '<i class="fa-solid fa-volume-high"></i>'
    : '<i class="fa-solid fa-volume-xmark"></i>';
  button.setAttribute("aria-label", settings.soundEnabled ? "Mute sound" : "Unmute sound");
}

function updateAudioVolume() {
  Object.values(sounds).forEach((sound) => {
    sound.volume = settings.soundVolume;
  });
}

function applyStudySettings() {
  els.app.classList.toggle("large-study-text", settings.largeText);
}

function playStudySound(type) {
  if (!settings.soundEnabled) return;
  const sound = sounds[type];
  if (!sound) return;
  sound.currentTime = 0;
  sound.play().catch(() => {});
}

function updateMasteryModal() {
  const set = getSelectedSet();
  const body = els.app.querySelector("#mastery-modal-body");
  if (!set || !body) return;

  const overall = Math.round(getOverallMasteryProgress(set) * 100);
  body.innerHTML = `
    <div class="mastery-modal-summary">
      <div class="mastery-chart-large" style="--segments: ${getMasteryChartGradient(set)}">
        <span>${overall}%</span>
      </div>
      <div class="mastery-summary-copy">
        <strong>${overall}% mastered overall</strong>
        <span>${countMastered(set)}/${set.cards.length} questions completely mastered</span>
        <div class="mastery-legend">
          ${masteryLevels.map((label, level) => `
            <span><i class="mastery-dot mastery-dot-${level}"></i>${escapeHtml(label)}</span>
          `).join("")}
        </div>
      </div>
    </div>
    <details class="mastery-term-dropdown" open>
      <summary>Term progress</summary>
      <div class="mastery-term-list">
        ${set.cards.map((card) => {
          const level = getMastery(card.id);
          return `
            <div class="mastery-term-row">
              <span class="mastery-dot mastery-dot-${level}"></span>
              <span class="rich-text ${hasArabic(card.term) ? "arabic-text" : ""}">${renderRichInline(card.term)}</span>
              <strong>${escapeHtml(getMasteryLevel(card.id))}</strong>
              <small>${level}/${masteryTarget}</small>
            </div>
          `;
        }).join("")}
      </div>
    </details>
  `;
}

function clearWrongDelay() {
  if (wrongTimer) {
    window.clearInterval(wrongTimer);
    wrongTimer = null;
  }
  locked = false;
  const pill = els.app.querySelector("#wait-pill");
  if (pill) pill.classList.add("hidden");
}

function showWrongBanner(answer, seconds = null) {
  const banner = els.app.querySelector("#wrong-banner");
  const text = els.app.querySelector("#wrong-banner-text");
  if (!banner || !text) return;
  const suffix = seconds === null ? "" : `${seconds > 0 ? ` · Continue in ${seconds}s` : " · Press any key to continue"}`;
  text.innerHTML = `Correct answer: <span class="rich-text ${hasArabic(answer) ? "arabic-text" : ""}">${renderRichInline(answer)}</span>${escapeHtml(suffix)}`;
  banner.classList.remove("show");
  window.requestAnimationFrame(() => banner.classList.add("show"));
}

function hideWrongBanner() {
  const banner = els.app.querySelector("#wrong-banner");
  if (banner) banner.classList.remove("show");
}

function getSelectedSet() {
  return sets.find((set) => set.id === selectedSetId);
}

function getMastery(id) {
  return session.mastery[id] || 0;
}

function getMisses(id) {
  return session.misses[id] || 0;
}

function getMasteryLevel(id) {
  return masteryLevels[getMastery(id)] || masteryLevels[0];
}

function setMastery(id, value) {
  session.mastery[id] = value;
}

function setMisses(id, value) {
  session.misses[id] = value;
}

function getTotalMasteryPoints(set = getSelectedSet()) {
  if (!set) return 0;
  return set.cards.reduce((total, card) => total + getMastery(card.id), 0);
}

function getOverallMasteryProgress(set = getSelectedSet()) {
  if (!set || !set.cards.length) return 0;
  return getTotalMasteryPoints(set) / (set.cards.length * masteryTarget);
}

function getMasteryChartGradient(set = getSelectedSet()) {
  if (!set || !set.cards.length) return "var(--mastery-0) 0deg 360deg";
  const slice = 360 / set.cards.length;
  return set.cards.map((card, index) => {
    const start = index * slice;
    const end = (index + 1) * slice;
    return `var(--mastery-${getMastery(card.id)}) ${start}deg ${end}deg`;
  }).join(", ");
}

function countMastered(set = getSelectedSet()) {
  if (!set) return 0;
  return set.cards.filter((card) => getMastery(card.id) >= masteryTarget).length;
}

function isSetMastered() {
  const set = getSelectedSet();
  return set && countMastered(set) === set.cards.length;
}

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

document.addEventListener("keydown", (event) => {
  const masteryModal = els.app.querySelector("#mastery-modal");
  if (event.key === "Escape" && masteryModal && !masteryModal.classList.contains("hidden")) {
    closeMasteryModal();
    return;
  }
  const settingsModal = els.app.querySelector("#settings-modal");
  if (event.key === "Escape" && settingsModal && !settingsModal.classList.contains("hidden")) {
    closeSettingsModal();
    return;
  }
  if (page !== "study") return;
  if (canAdvance && !completed && !event.metaKey && !event.ctrlKey && !event.altKey) {
    event.preventDefault();
    askNext();
    return;
  }
  if (/^[1-4]$/.test(event.key) && !locked && currentCard && !canAdvance && !completed) {
    const button = els.app.querySelector(`.game-answer[data-index="${event.key}"]`);
    if (button) {
      event.preventDefault();
      button.click();
    }
  }
});

els.brandLink.addEventListener("click", () => route("discover"));
els.navDiscover.addEventListener("click", () => route("discover"));
els.navCreate.addEventListener("click", () => route("create"));

async function init() {
  renderLoading();
  try {
    sets = await loadBuiltInSets();
    selectedSetId = sets[0]?.id || null;
    route("discover");
  } catch (error) {
    renderLoadError(error);
  }
}

init();
