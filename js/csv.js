export function parseSetCsv(text) {
  const rows = parseCsvRows(text);

  if (isQuestionCsv(rows)) {
    const headerIndex = rows.findIndex((row, index) => index >= 2 && row[0]?.trim().toLowerCase() === "question");
    const headers = rows[headerIndex].map((header) => header.trim().toLowerCase());
    const questionIndex = headers.indexOf("question");
    const correctIndex = headers.indexOf("correct");
    const timeLimitIndex = headers.indexOf("time_limit");
    const optionKeys = ["a", "b", "c", "d"];
    const optionIndexes = optionKeys.map((key) => headers.indexOf(key));

    return {
      title: readMetadataValue(rows[0], "set_title"),
      description: readMetadataValue(rows[1], "set_description"),
      cards: rows
        .slice(headerIndex + 1)
        .map((row) => {
          const correct = row[correctIndex]?.trim().toLowerCase();
          const options = optionKeys
            .map((key, index) => ({
              key,
              definition: row[optionIndexes[index]]?.trim() || "",
            }))
            .filter((option) => option.definition);
          const correctOption = options.find((option) => option.key === correct);

          return {
            term: row[questionIndex]?.trim(),
            definition: correctOption?.definition,
            options,
            correct,
            timeLimit: row[timeLimitIndex]?.trim(),
          };
        })
        .filter((card) => card.term && card.definition && card.options.length >= 2),
    };
  }

  return {
    title: "",
    description: "",
    cards: parseLegacyCards(rows),
  };
}

export function parseCsv(text) {
  return parseSetCsv(text).cards;
}

function parseCsvRows(text) {
  const delimiter = detectDelimiter(text);
  const rows = [];
  let row = [];
  let value = "";
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];
    if (char === '"' && quoted && next === '"') {
      value += '"';
      i += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === delimiter && !quoted) {
      row.push(value);
      value = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && next === "\n") i += 1;
      row.push(value);
      if (row.some((cell) => cell.trim())) rows.push(row);
      row = [];
      value = "";
    } else {
      value += char;
    }
  }

  row.push(value);
  if (row.some((cell) => cell.trim())) rows.push(row);

  return rows;
}

function isQuestionCsv(rows) {
  return (
    rows.length >= 4 &&
    rows[0][0]?.trim().toLowerCase() === "set_title" &&
    rows[1][0]?.trim().toLowerCase() === "set_description" &&
    rows.some((row, index) => index >= 2 && row[0]?.trim().toLowerCase() === "question")
  );
}

function readMetadataValue(row, key) {
  if (row?.[0]?.trim().toLowerCase() !== key) return "";
  return row.slice(1).join(",").trim();
}

function parseLegacyCards(rows) {
  const usefulRows = rows.map((csvRow) => csvRow.slice(0, 2));
  const [first] = usefulRows;
  const hasHeader =
    first &&
    first[0]?.trim().toLowerCase() === "term" &&
    ["definition", "answer", "meaning"].includes(first[1]?.trim().toLowerCase());

  return (hasHeader ? usefulRows.slice(1) : usefulRows)
    .map(([term, definition]) => [term?.trim(), definition?.trim()])
    .filter(([term, definition]) => term && definition);
}

export async function readCsvFile(file) {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(buffer);
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder("utf-16be").decode(buffer);
  }
  return new TextDecoder("utf-8").decode(buffer);
}

function detectDelimiter(text) {
  const sample = text
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .slice(0, 5)
    .join("\n");
  const delimiters = [",", ";", "\t", "،"];
  return delimiters
    .map((delimiter) => ({
      delimiter,
      count: countDelimiter(sample, delimiter),
    }))
    .sort((a, b) => b.count - a.count)[0].delimiter;
}

function countDelimiter(text, delimiter) {
  let count = 0;
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];
    if (char === '"' && quoted && next === '"') {
      i += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === delimiter && !quoted) {
      count += 1;
    }
  }
  return count;
}

