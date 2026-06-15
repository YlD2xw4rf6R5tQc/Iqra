export function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function renderRichText(value) {
  return renderRichNodes(parseRichInline(value), true);
}

export function renderRichInline(value) {
  return renderRichNodes(parseRichInline(value), false);
}

function parseRichInline(value) {
  return parseRichSegment(String(value), 0, String(value).length).nodes;
}

function parseRichSegment(text, start, end, stopDelimiter = "") {
  const nodes = [];
  let buffer = "";
  let i = start;

  const flushText = () => {
    if (!buffer) return;
    nodes.push({ type: "text", value: buffer });
    buffer = "";
  };

  while (i < end) {
    if (stopDelimiter && text.startsWith(stopDelimiter, i)) {
      flushText();
      return { nodes, index: i + stopDelimiter.length, closed: true };
    }

    if (text[i] === "`") {
      const close = text.indexOf("`", i + 1);
      if (close > i + 1 && !text.slice(i + 1, close).includes("\n")) {
        flushText();
        nodes.push({ type: "code", value: text.slice(i + 1, close) });
        i = close + 1;
        continue;
      }
    }

    if (text.startsWith("![", i)) {
      const parsedImage = parseRichImage(text, i, end);
      if (parsedImage) {
        flushText();
        nodes.push(parsedImage.node);
        i = parsedImage.index;
        continue;
      }
    }

    if (text[i] === "[") {
      const parsedLink = parseRichLink(text, i, end);
      if (parsedLink) {
        flushText();
        nodes.push(parsedLink.node);
        i = parsedLink.index;
        continue;
      }
    }

    if (text[i] === "{") {
      const parsedStyle = parseRichStyle(text, i, end);
      if (parsedStyle) {
        flushText();
        nodes.push(parsedStyle.node);
        i = parsedStyle.index;
        continue;
      }
    }

    const delimiter = getRichDelimiter(text, i);
    if (delimiter) {
      const inner = parseRichSegment(text, i + delimiter.marker.length, end, delimiter.marker);
      if (inner.closed) {
        flushText();
        nodes.push({
          type: delimiter.type,
          children: inner.nodes,
        });
        i = inner.index;
        continue;
      }
    }

    buffer += text[i];
    i += 1;
  }

  flushText();
  return { nodes, index: i, closed: false };
}

function parseRichImage(text, start, end) {
  const altEnd = text.indexOf("]", start + 2);
  if (altEnd < start + 2 || altEnd + 1 >= end || text[altEnd + 1] !== "(") return null;

  const srcEnd = text.indexOf(")", altEnd + 2);
  if (srcEnd <= altEnd + 2) return null;

  const src = text.slice(altEnd + 2, srcEnd).trim();
  if (!isSafeRichImageSrc(src)) return null;

  return {
    index: srcEnd + 1,
    node: {
      type: "image",
      alt: text.slice(start + 2, altEnd),
      src,
    },
  };
}

function parseRichLink(text, start, end) {
  const labelEnd = text.indexOf("]", start + 1);
  if (labelEnd <= start + 1 || labelEnd + 1 >= end || text[labelEnd + 1] !== "(") return null;

  const hrefEnd = text.indexOf(")", labelEnd + 2);
  if (hrefEnd <= labelEnd + 2) return null;

  const href = text.slice(labelEnd + 2, hrefEnd).trim();
  if (!isSafeRichHref(href)) return null;

  return {
    index: hrefEnd + 1,
    node: {
      type: "link",
      href,
      children: parseRichSegment(text, start + 1, labelEnd).nodes,
    },
  };
}

function parseRichStyle(text, start, end) {
  const separator = text.indexOf("|", start + 1);
  if (separator <= start + 1) return null;

  const attrs = parseRichStyleAttrs(text.slice(start + 1, separator));
  if (!attrs) return null;

  const inner = parseRichSegment(text, separator + 1, end, "}");
  if (!inner.closed) return null;

  return {
    index: inner.index,
    node: {
      type: "span",
      attrs,
      children: inner.nodes,
    },
  };
}

function parseRichStyleAttrs(value) {
  const attrs = {};
  const declarations = value.split(";").map((item) => item.trim()).filter(Boolean);
  for (const declaration of declarations) {
    const separator = declaration.indexOf(":");
    if (separator < 1) return null;

    const key = declaration.slice(0, separator).trim().toLowerCase();
    const rawValue = declaration.slice(separator + 1).trim();
    if (key === "color") {
      const color = normalizeRichColor(rawValue);
      if (!color) return null;
      attrs.color = color;
    } else if (key === "size") {
      const size = normalizeRichSize(rawValue);
      if (!size) return null;
      attrs.size = size;
    } else {
      return null;
    }
  }
  return attrs.color || attrs.size ? attrs : null;
}

function getRichDelimiter(text, index) {
  if (text.startsWith("**", index)) return { marker: "**", type: "strong" };
  if (text.startsWith("__", index)) return { marker: "__", type: "underline" };
  if (text[index] === "*") return { marker: "*", type: "em" };
  if (text[index] === "_") return { marker: "_", type: "em" };
  return null;
}

function renderRichNodes(nodes, multiline) {
  return nodes.map((node) => renderRichNode(node, multiline)).join("");
}

function renderRichNode(node, multiline) {
  if (node.type === "text") {
    const html = escapeHtml(node.value);
    return multiline ? html.replaceAll("\n", "<br>") : html;
  }
  if (node.type === "code") return `<code>${escapeHtml(node.value)}</code>`;

  const children = renderRichNodes(node.children || [], multiline);
  if (node.type === "strong") return `<strong>${children}</strong>`;
  if (node.type === "underline") return `<u>${children}</u>`;
  if (node.type === "em") return `<em>${children}</em>`;
  if (node.type === "link") {
    return `<a href="${escapeHtml(node.href)}" target="_blank" rel="noopener noreferrer">${children}</a>`;
  }
  if (node.type === "image") {
    return `<img class="rich-image" src="${escapeHtml(node.src)}" alt="${escapeHtml(node.alt)}" loading="lazy" />`;
  }
  if (node.type === "span") {
    const styles = [];
    if (node.attrs.color) styles.push(`color: ${node.attrs.color}`);
    if (node.attrs.size) styles.push(`font-size: ${node.attrs.size}`);
    return `<span style="${escapeHtml(styles.join("; "))}">${children}</span>`;
  }
  return "";
}

function isSafeRichHref(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function isSafeRichImageSrc(value) {
  if (!value || /[\n\r<>"']/.test(value) || value.startsWith("//")) return false;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return isSafeRichHref(value);
  return true;
}

// i might end up reworking this bc this can get counterintuitive fast
function normalizeRichColor(value) {
  const color = value.trim().toLowerCase();
  const namedColors = new Set([
    "black",
    "blue",
    "brown",
    "cyan",
    "gold",
    "gray",
    "green",
    "grey",
    "indigo",
    "lime",
    "magenta",
    "navy",
    "orange",
    "pink",
    "purple",
    "red",
    "teal",
    "violet",
    "white",
    "yellow",
  ]);
  if (/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(color)) return color;
  return namedColors.has(color) ? color : "";
}

function normalizeRichSize(value) {
  const sizes = {
    tiny: "0.72em",
    small: "0.86em",
    normal: "1em",
    large: "1.25em",
    huge: "1.55em",
  };
  return sizes[value.trim().toLowerCase()] || "";
}

export function hasArabic(value) {
  return /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/.test(String(value));
}

