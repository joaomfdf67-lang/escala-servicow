const DEFAULT_OPTIONS = Object.freeze({
  lineTolerance: 2,
  columnGap: 48,
  boldGap: 24,
  pageColumnGap: 120,
});

const HEADER_WORDS = new Set([
  "posto", "graduacao", "nome", "nomes", "militar", "militares", "identificacao",
  "antiguidade", "observacao", "observacoes", "assinatura", "funcao", "completo", "completa",
  "de", "guerra", "vinculo", "ordem", "numero",
]);

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validateOptions(options) {
  if (!isPlainObject(options)) throw new TypeError("As opções do parser devem ser um objeto.");
  for (const key of Object.keys(DEFAULT_OPTIONS)) {
    if (options[key] !== undefined &&
        (typeof options[key] !== "number" || !Number.isFinite(options[key]) || options[key] <= 0)) {
      throw new RangeError(`A opção "${key}" deve ser um número positivo.`);
    }
  }
}

function validateItems(items) {
  if (!Array.isArray(items)) throw new TypeError("Os itens de texto do PDF.js devem ser uma lista.");
  items.forEach((item, index) => {
    if (!isPlainObject(item) || typeof item.str !== "string") {
      throw new TypeError(`O item de texto ${index} precisa conter uma propriedade "str" textual.`);
    }
    if (!Array.isArray(item.transform) || item.transform.length < 6 ||
        !Number.isFinite(item.transform[4]) || !Number.isFinite(item.transform[5])) {
      throw new TypeError(`O item de texto ${index} precisa conter coordenadas válidas em "transform".`);
    }
    if (item.width !== undefined && (!Number.isFinite(item.width) || item.width < 0)) {
      throw new TypeError(`A largura do item de texto ${index} é inválida.`);
    }
  });
}

export function validatePdfTextContent(textContent) {
  if (!isPlainObject(textContent)) {
    throw new TypeError("O conteúdo extraído pelo PDF.js deve ser um objeto.");
  }
  validateItems(textContent.items);
  if (textContent.styles !== undefined && !isPlainObject(textContent.styles)) {
    throw new TypeError('A propriedade "styles" do PDF.js deve ser um objeto.');
  }
  return true;
}

function getOptions(options) {
  validateOptions(options);
  return { ...DEFAULT_OPTIONS, ...options };
}

function normalizedItem(item) {
  return {
    original: item,
    text: item.str.trim(),
    x: item.transform[4],
    y: item.transform[5],
    width: item.width || 0,
  };
}

function columnize(line, gap) {
  const columns = [];
  for (const item of line.items) {
    const previous = columns[columns.length - 1];
    const previousEnd = previous ? Math.max(...previous.items.map(part => part.x + part.width)) : 0;
    if (!previous || item.x - previousEnd > gap) {
      columns.push({ x: item.x, items: [item] });
    } else {
      previous.items.push(item);
    }
  }
  return columns.map(column => ({
    x: column.x,
    text: column.items.map(item => item.text).filter(Boolean).join(" ").trim(),
    items: column.items.map(item => item.original),
  }));
}

export function groupPdfTextItems(items, options = {}) {
  validateItems(items);
  const { lineTolerance, columnGap } = getOptions(options);
  const ordered = items
    .map(normalizedItem)
    .filter(item => item.text)
    .sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = [];

  for (const item of ordered) {
    let line = lines.find(candidate => Math.abs(candidate.y - item.y) <= lineTolerance);
    if (!line) {
      line = { y: item.y, items: [] };
      lines.push(line);
    }
    line.items.push(item);
    line.y = line.items.reduce((sum, part) => sum + part.y, 0) / line.items.length;
  }

  return lines
    .map(line => {
      line.items.sort((a, b) => a.x - b.x);
      return {
        y: line.y,
        columns: columnize(line, columnGap),
        items: line.items.map(item => item.original),
      };
    })
    .sort((a, b) => b.y - a.y);
}

function normalizedText(text) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

function isBold(item, styles) {
  const style = styles[item.fontName] || {};
  const font = `${item.fontName || ""} ${style.fontFamily || ""} ${style.fontWeight || ""} ${style.fontStyle || ""}`;
  return /(?:bold|black|heavy)/i.test(font) ||
    (typeof style.fontWeight === "number" && style.fontWeight >= 600);
}

function joinItems(items) {
  let result = "";
  for (const item of items) {
    const value = item.str.trim();
    if (!value) continue;
    if (result && !/[\s([{\/-]$/.test(result) && !/^[,.;:!?%)\]}]/.test(value)) result += " ";
    result += value;
  }
  return result.trim();
}

function boldRuns(lineItems, styles, maxGap) {
  const runs = [];
  let run = null;
  for (const item of lineItems) {
    if (!item.str.trim()) continue;
    const current = isBold(item, styles);
    const x = item.transform[4];
    const width = item.width || 0;
    if (!current) {
      run = null;
      continue;
    }
    if (!run || x - run.end > maxGap) {
      run = { items: [item], end: x + width };
      runs.push(run);
    } else {
      run.items.push(item);
      run.end = Math.max(run.end, x + width);
    }
  }
  return runs.map(candidate => ({ text: joinItems(candidate.items), items: candidate.items }));
}

function isIgnorableLine(text) {
  const value = normalizedText(text);
  if (!value) return true;
  if (/^(?:pagina|pag\.?|folha)\s*\d+(?:\s*(?:de|\/)\s*\d+)?$/.test(value)) return true;
  if (/^\d+\s*(?:\/|de)\s*\d+$/.test(value) || /^\d+$/.test(value)) return true;
  if (/^(?:\d{1,2}[/-]){2}\d{2,4}$/.test(value) || /^\d{4}-\d{2}-\d{2}$/.test(value)) return true;
  if (/^(?:data|em|emitido em|atualizado em)\s*:?\s*(?:(?:\d{1,2}[/-]){2}\d{2,4}|\d{4}-\d{2}-\d{2})$/.test(value)) return true;
  if (/\b(?:boletim interno|ministerio da defesa|exercito brasileiro|escala de servico|relacao nominal|relacao do efetivo)\b/.test(value)) return true;
  if (/^bi(?:\s|$)/.test(value)) return true;
  if (/\bbi\s*(?:n[ºo.]?\s*)?\d+\b/.test(value) ||
      /\bbi\b.*\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/.test(value)) return true;

  const words = value.split(/[\s|;,:/]+/).filter(Boolean);
  return words.length > 0 && words.every(word => HEADER_WORDS.has(word) || /^\d+$/.test(word));
}

function hasEV(rankText) {
  return /\bev\b/i.test(rankText);
}

function isKnownRank(text) {
  return /^(?:3\s*(?:[º°o]\s*)?(?:sgt|sargento)|cb|cabo|sd|soldado)(?:\s+(?:ep|ev))?$/i.test(normalizedText(text).replace(/[.,]/g, ""));
}

function isRankAnchor(text) {
  return isKnownRank(text) || /^(?:3\s*[º°o]?|sgt|cb|cabo|sd|soldado)$/i.test(normalizedText(text));
}

function splitIntoPageColumns(items, minimumGap) {
  const anchors = [];
  for (const item of items) {
    if (!isRankAnchor(item.str)) continue;
    const x = item.transform[4];
    let anchor = anchors.find(candidate => Math.abs(candidate.x - x) <= 20);
    if (!anchor) {
      anchor = { x, positions: [] };
      anchors.push(anchor);
    }
    anchor.positions.push(x);
    anchor.x = anchor.positions.reduce((sum, position) => sum + position, 0) / anchor.positions.length;
  }
  anchors.sort((a, b) => a.x - b.x);
  const boundaries = [];
  for (let index = 1; index < anchors.length; index += 1) {
    if (anchors[index].x - anchors[index - 1].x > minimumGap) {
      boundaries.push((anchors[index].x + anchors[index - 1].x) / 2);
    }
  }
  if (!boundaries.length) return [items];

  const columns = Array.from({ length: boundaries.length + 1 }, () => []);
  for (const item of items) {
    const x = item.transform[4];
    let columnIndex = 0;
    while (columnIndex < boundaries.length && x >= boundaries[columnIndex]) columnIndex += 1;
    columns[columnIndex].push(item);
  }
  return columns.filter(column => column.length);
}

function mapRank(rawRank) {
  const ev = hasEV(rawRank);
  const core = normalizedText(rawRank).replace(/\b(?:ep|ev)\b/g, "").replace(/[.,]/g, "").trim();
  let canonical = rawRank.trim();
  if (/^3\s*(?:[º°o]\s*)?(?:sgt|sargento)$/.test(core)) canonical = "3º Sgt";
  else if (/^(?:cb|cabo)$/.test(core)) canonical = "Cb";
  else if (/^(?:sd|soldado)$/.test(core)) canonical = "Sd";
  if (canonical === rawRank.trim() && !/^(?:3º Sgt|Cb|Sd)$/.test(canonical)) {
    return { posto: rawRank.trim() || null, vinculo: ev ? "EV" : "EP", unknown: Boolean(rawRank.trim()) };
  }
  return {
    posto: ev ? `${canonical} EV` : canonical,
    vinculo: ev ? "EV" : "EP",
    unknown: false,
  };
}

function makeRecord(rankText, completeName, warName, y, issue, boldCandidates = []) {
  const rank = mapRank(rankText);
  const reviewReasons = [];
  if (rank.unknown) reviewReasons.push("unknownPost");
  if (!rankText) reviewReasons.push("unknownPost");
  if (issue) reviewReasons.push(issue);
  return {
    nome_completo: completeName,
    nome_de_guerra: warName,
    guerra: warName || "",
    posto: rank.posto,
    vinculo: rank.vinculo,
    needsReview: reviewReasons.length > 0,
    reviewReasons,
    boldCandidates,
    sourceY: y,
  };
}

function getTableColumns(line) {
  const columns = [];
  const labels = line.columns.map(column =>
    normalizedText(column.text).replace(/[./:]/g, " ").replace(/\s+/g, " ").trim());
  for (let index = 0; index < line.columns.length; index += 1) {
    const column = line.columns[index];
    let label = labels[index];
    if (label === "nome" && labels[index + 1] === "de guerra") {
      label = "nome de guerra";
      index += 1;
    } else if (label === "nome" && labels[index + 1] === "de" && labels[index + 2] === "guerra") {
      label = "nome de guerra";
      index += 2;
    } else if (label === "nome de" && labels[index + 1] === "guerra") {
      label = "nome de guerra";
      index += 1;
    } else if (label === "posto" && labels[index + 1] === "graduacao") {
      label = "posto graduacao";
      index += 1;
    }
    let field = "";
    if (/^(?:posto|graduacao|posto graduacao)$/.test(label)) field = "posto";
    else if (/^(?:nome de guerra|nome guerra)$/.test(label)) field = "guerra";
    else if (/^(?:nome completo|nome)$/.test(label)) field = "nome";
    else if (label === "vinculo") field = "vinculo";
    else field = `ignorado${columns.length}`;
    columns.push({ field, x: column.x });
  }
  if (!columns.some(column => column.field === "posto") ||
      !columns.some(column => column.field === "guerra") ||
      new Set(columns.map(column => column.field)).size !== columns.length) return null;
  return columns;
}

function parseTableLine(line, columns) {
  const values = Object.fromEntries(columns.map(column => [column.field, []]));
  for (const item of line.items) {
    const x = item.transform[4];
    let index = 0;
    while (index + 1 < columns.length && x >= (columns[index].x + columns[index + 1].x) / 2) index += 1;
    values[columns[index].field].push(item);
  }
  const rankText = joinItems(values.posto);
  const warName = joinItems(values.guerra);
  const completeName = values.nome ? joinItems(values.nome) : "";
  if (!rankText && !warName && !completeName) return null;
  const affiliation = values.vinculo ? joinItems(values.vinculo).toUpperCase() : "";
  const rankWithAffiliation = affiliation === "EV" && !hasEV(rankText) ? `${rankText} EV` : rankText;
  const record = makeRecord(rankWithAffiliation, completeName || null, warName || null, line.y,
    warName ? null : "missingWarName");
  const rankAffiliation = /\b(?:EP|EV)\b/i.exec(rankText)?.[0].toUpperCase();
  if (values.vinculo && (!["EP", "EV"].includes(affiliation) ||
      (rankAffiliation && rankAffiliation !== affiliation))) {
    record.needsReview = true;
    record.reviewReasons.push("unknownAffiliation");
  }
  return record;
}

function splitCompactRank(items) {
  const text = joinItems(items);
  const match = /^(?:3\s*[º°o]?\s*(?:sgt|sargento)|cabo|cb|soldado|sd)(?:\s+(?:ep|ev))?(?=\s)\s+/i.exec(text);
  if (!match) return null;
  let remaining = match[0].trimEnd().length;
  const nameItems = [];
  for (const item of items) {
    const value = item.str.trim();
    if (!value) continue;
    if (remaining >= value.length) {
      remaining -= value.length;
      if (remaining > 0) remaining -= 1;
    } else if (remaining > 0) {
      const rest = value.slice(remaining).trim();
      if (rest) nameItems.push({ ...item, str: rest, fontName: "" });
      remaining = 0;
    } else {
      nameItems.push(item);
    }
  }
  return nameItems.length ? { rankText: match[0].trim(), nameItems } : null;
}

export function parsePersonnelPdfText(textContent, options = {}) {
  validatePdfTextContent(textContent);
  const settings = getOptions(options);
  const records = [];

  for (const pageColumn of splitIntoPageColumns(textContent.items, settings.pageColumnGap)) {
    const lines = groupPdfTextItems(pageColumn, settings);
    let tableColumns = null;
    for (const line of lines) {
      const text = line.items.map(item => item.str.trim()).filter(Boolean).join(" ");
      const header = getTableColumns(line);
      if (header) {
        tableColumns = header;
        continue;
      }
      if (isIgnorableLine(text)) continue;
      if (tableColumns) {
        const record = parseTableLine(line, tableColumns);
        if (record) records.push(record);
        continue;
      }
      const rankColumn = line.columns[0];
      let nameItems = rankColumn
        ? line.items.filter(item => !rankColumn.items.includes(item))
        : [];
      let rankText = rankColumn ? rankColumn.text : "";
      if (!isKnownRank(rankText)) {
        const compact = splitCompactRank(line.items);
        if (compact) {
          rankText = compact.rankText;
          nameItems = compact.nameItems;
        }
      }
      const completeName = nameItems.length ? joinItems(nameItems) : null;
      const runs = nameItems.length
        ? boldRuns(nameItems, textContent.styles || {}, settings.boldGap)
        : [];
      if (runs.length > 1) {
        records.push(makeRecord(rankText, completeName, null, line.y, "ambiguousBold", runs.map(run => run.text)));
        continue;
      }
      if (runs.length === 1) {
        records.push(makeRecord(rankText, completeName, runs[0].text || null, line.y));
        continue;
      }

      if (rankColumn && nameItems.length) {
        const candidates = String(completeName || "").split(/\s+/).filter(Boolean);
        records.push(makeRecord(rankText, completeName, null, line.y, "missingBold", candidates));
      }
    }
  }
  return records;
}
