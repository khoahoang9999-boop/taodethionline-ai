/**
 * Automatic SVG Diagram Connector & Z-Order Repair Utility.
 *
 * Fixes common AI-generated SVG flaws in mind maps, flowcharts, folder trees,
 * and block diagrams WITHOUT touching mathematical geometry figures:
 * 1. Detects diagram node boxes (<rect>/<ellipse> containing <text>).
 * 2. Analytically snaps and clips connector <line> (and straight 2-point <path>)
 *    endpoints cleanly to the exact outer border of connected node boxes so lines
 *    NEVER stab through boxes or overlap text labels.
 * 3. Reorders top-level connector lines/paths behind opaque node boxes and text
 *    (right after <defs> and background <rect>) as a double safeguard.
 *
 * Pure TypeScript with zero browser DOM dependency — works identically in
 * React UI preview, Word .docx PNG rasterization, and Node/Express backend.
 */

interface NodeBox {
  id: number;
  kind: "rect" | "ellipse";
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  rx?: number;
  ry?: number;
  hasText: boolean;
}

function getAttr(tag: string, name: string): string | null {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i");
  const m = tag.match(re);
  if (!m) return null;
  return m[1] !== undefined ? m[1] : m[2];
}

function getNumAttr(tag: string, name: string, fallback: number = NaN): number {
  const raw = getAttr(tag, name);
  if (raw === null) return fallback;
  const val = parseFloat(raw);
  return Number.isFinite(val) ? val : fallback;
}

function setNumAttr(tag: string, name: string, value: number): string {
  const formatted = Number(value.toFixed(1)).toString();
  const re = new RegExp(`(\\b${name}\\s*=\\s*)(?:"[^"]*"|'[^']*')`, "i");
  if (re.test(tag)) {
    return tag.replace(re, `$1"${formatted}"`);
  }
  return tag.replace(/(\/?\s*>)$/, ` ${name}="${formatted}"$1`);
}

function isOpaqueFill(fill: string | null): boolean {
  if (!fill) return false;
  const f = fill.trim().toLowerCase();
  return f !== "" && f !== "none" && f !== "transparent";
}

function pointInsideBox(px: number, py: number, box: NodeBox, pad: number = 0): boolean {
  return (
    px >= box.x - pad &&
    px <= box.x + box.w + pad &&
    py >= box.y - pad &&
    py <= box.y + box.h + pad
  );
}

function distPointToBox(px: number, py: number, box: NodeBox): number {
  const dx = Math.max(box.x - px, 0, px - (box.x + box.w));
  const dy = Math.max(box.y - py, 0, py - (box.y + box.h));
  return Math.hypot(dx, dy);
}

/**
 * Computes the exact point where a ray starting at `node` center heading toward
 * `(targetX, targetY)` exits the outer border of `node`.
 */
function clipFromNodeCenter(
  node: NodeBox,
  targetX: number,
  targetY: number,
  outwardPadding: number = 0
): { x: number; y: number } {
  const dx = targetX - node.cx;
  const dy = targetY - node.cy;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return { x: node.cx, y: node.cy };

  let t = 0;
  if (node.kind === "ellipse" && node.rx && node.ry) {
    const denom = Math.hypot(dx / node.rx, dy / node.ry);
    t = denom > 1e-6 ? 1 / denom : 0;
  } else {
    const halfW = node.w / 2;
    const halfH = node.h / 2;
    const tx = Math.abs(dx) > 1e-6 ? halfW / Math.abs(dx) : Infinity;
    const ty = Math.abs(dy) > 1e-6 ? halfH / Math.abs(dy) : Infinity;
    t = Math.min(tx, ty);
  }

  const exitX = node.cx + dx * t;
  const exitY = node.cy + dy * t;
  if (outwardPadding !== 0) {
    return {
      x: exitX + (dx / len) * outwardPadding,
      y: exitY + (dy / len) * outwardPadding,
    };
  }
  return { x: exitX, y: exitY };
}

/**
 * Mask out `<defs>...</defs>` and `<style>...</style>` regions so we never inspect
 * or mutate marker definitions inside `<defs>`.
 */
function maskExcludedRanges(svg: string): Array<{ start: number; end: number }> {
  const ranges: Array<{ start: number; end: number }> = [];
  const re = /<(defs|style|clipPath|mask)\b[^>]*>[\s\S]*?<\/\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(svg)) !== null) {
    ranges.push({ start: m.index, end: m.index + m[0].length });
  }
  return ranges;
}

function isInRanges(index: number, ranges: Array<{ start: number; end: number }>): boolean {
  return ranges.some((r) => index >= r.start && index < r.end);
}

/**
 * Parse viewBox dimensions (or width/height fallback) from the opening `<svg ...>` tag.
 */
function parseViewBox(svg: string): { x: number; y: number; w: number; h: number } {
  const openTagMatch = svg.match(/<svg\b[^>]*>/i);
  const openTag = openTagMatch ? openTagMatch[0] : "";
  const vb = getAttr(openTag, "viewBox");
  if (vb) {
    const nums = vb
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (nums.length === 4 && nums.every(Number.isFinite) && nums[2] > 0 && nums[3] > 0) {
      return { x: nums[0], y: nums[1], w: nums[2], h: nums[3] };
    }
  }
  const w = getNumAttr(openTag, "width", 360);
  const h = getNumAttr(openTag, "height", 200);
  return { x: 0, y: 0, w: w > 0 ? w : 360, h: h > 0 ? h : 200 };
}

/**
 * Splits the inner content of `<svg>...</svg>` into top-level tokens (elements & whitespace/comments)
 * so we can safely move top-level connector lines behind node boxes without corrupting nested `<g>` groups.
 */
function splitTopLevelSvgElements(inner: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  const n = inner.length;

  while (i < n) {
    const lt = inner.indexOf("<", i);
    if (lt === -1) {
      tokens.push(inner.slice(i));
      break;
    }
    if (lt > i) {
      tokens.push(inner.slice(i, lt));
    }
    // Comment
    if (inner.startsWith("<!--", lt)) {
      const end = inner.indexOf("-->", lt + 4);
      if (end === -1) {
        tokens.push(inner.slice(lt));
        break;
      }
      tokens.push(inner.slice(lt, end + 3));
      i = end + 3;
      continue;
    }
    // Tag
    const gt = inner.indexOf(">", lt);
    if (gt === -1) {
      tokens.push(inner.slice(lt));
      break;
    }
    const openTag = inner.slice(lt, gt + 1);
    if (openTag.endsWith("/>") || openTag.startsWith("</") || openTag.startsWith("<?")) {
      tokens.push(openTag);
      i = gt + 1;
      continue;
    }
    const nameMatch = openTag.match(/^<([a-zA-Z0-9_:-]+)/);
    if (!nameMatch) {
      tokens.push(openTag);
      i = gt + 1;
      continue;
    }
    const tagName = nameMatch[1];
    let depth = 1;
    let cursor = gt + 1;
    const tagRe = new RegExp(`<(\\/)?${tagName}\\b[^>]*>`, "gi");
    tagRe.lastIndex = cursor;
    let m: RegExpExecArray | null;
    let closeEnd = -1;
    while ((m = tagRe.exec(inner)) !== null) {
      const full = m[0];
      const isClose = Boolean(m[1]);
      const isSelfClosing = full.endsWith("/>");
      if (isClose) {
        depth -= 1;
        if (depth === 0) {
          closeEnd = m.index + full.length;
          break;
        }
      } else if (!isSelfClosing) {
        depth += 1;
      }
    }
    if (closeEnd === -1) {
      tokens.push(inner.slice(lt));
      break;
    }
    tokens.push(inner.slice(lt, closeEnd));
    i = closeEnd;
  }

  return tokens;
}

/**
 * Repairs misaligned connector lines and broken z-order in AI-generated diagram SVGs
 * (mind maps, flowcharts, folder trees, block diagrams).
 * Safe no-op for Math geometry figures (triangles, circles, coordinate graphs).
 */
export function fixDiagramSvg(rawSvg?: string): string {
  if (!rawSvg || typeof rawSvg !== "string") return rawSvg || "";
  const trimmed = rawSvg.trim();
  if (!trimmed.includes("<svg") || !trimmed.includes("</svg>")) return rawSvg;

  try {
    const vb = parseViewBox(trimmed);
    const excluded = maskExcludedRanges(trimmed);

    // 1. Collect all text anchor points (outside <defs>)
    const textPoints: Array<{ x: number; y: number }> = [];
    const textRe = /<text\b[^>]*>([\s\S]*?)<\/text>/gi;
    let tm: RegExpExecArray | null;
    while ((tm = textRe.exec(trimmed)) !== null) {
      if (isInRanges(tm.index, excluded)) continue;
      const open = tm[0].slice(0, tm[0].indexOf(">") + 1);
      if (getAttr(open, "transform")) continue;
      const tx = getNumAttr(open, "x");
      const ty = getNumAttr(open, "y");
      if (Number.isFinite(tx) && Number.isFinite(ty)) {
        textPoints.push({ x: tx, y: ty });
      }
    }

    // 2. Collect candidate diagram node boxes (<rect> and <ellipse>, excluding full background & tiny rects)
    const candidateNodes: NodeBox[] = [];
    let nextNodeId = 1;

    const rectRe = /<rect\b[^>]*\/?>/gi;
    let rm: RegExpExecArray | null;
    while ((rm = rectRe.exec(trimmed)) !== null) {
      if (isInRanges(rm.index, excluded)) continue;
      const tag = rm[0];
      if (getAttr(tag, "transform")) continue;
      const x = getNumAttr(tag, "x", 0);
      const y = getNumAttr(tag, "y", 0);
      const w = getNumAttr(tag, "width");
      const h = getNumAttr(tag, "height");
      if (!Number.isFinite(w) || !Number.isFinite(h)) continue;
      // Ignore full-canvas background rectangles
      if (w >= vb.w * 0.80 && h >= vb.h * 0.80) continue;
      // Ignore tiny decorations (dots, small right-angle square markers)
      if (w < 24 || h < 14) continue;

      const fill = getAttr(tag, "fill");
      const rx = getNumAttr(tag, "rx", 0);
      const ry = getNumAttr(tag, "ry", 0);
      const box: NodeBox = {
        id: nextNodeId++,
        kind: "rect",
        x,
        y,
        w,
        h,
        cx: x + w / 2,
        cy: y + h / 2,
        hasText: false,
      };
      box.hasText = textPoints.some((pt) => pointInsideBox(pt.x, pt.y, box, 4));
      if (box.hasText || ((rx > 0 || ry > 0) && isOpaqueFill(fill))) {
        candidateNodes.push(box);
      }
    }

    const ellipseRe = /<ellipse\b[^>]*\/?>/gi;
    let em: RegExpExecArray | null;
    while ((em = ellipseRe.exec(trimmed)) !== null) {
      if (isInRanges(em.index, excluded)) continue;
      const tag = em[0];
      if (getAttr(tag, "transform")) continue;
      const cx = getNumAttr(tag, "cx");
      const cy = getNumAttr(tag, "cy");
      const rx = getNumAttr(tag, "rx");
      const ry = getNumAttr(tag, "ry");
      if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(rx) || !Number.isFinite(ry)) continue;
      if (rx < 16 || ry < 10) continue;
      const box: NodeBox = {
        id: nextNodeId++,
        kind: "ellipse",
        x: cx - rx,
        y: cy - ry,
        w: rx * 2,
        h: ry * 2,
        cx,
        cy,
        rx,
        ry,
        hasText: false,
      };
      box.hasText = textPoints.some((pt) => pointInsideBox(pt.x, pt.y, box, 4));
      if (box.hasText) {
        candidateNodes.push(box);
      }
    }

    // Only activate diagram connector repair when at least 2 text-containing node boxes exist
    // (protects Math geometry figures like triangles, circles, angles, coordinate axes).
    const nodesWithText = candidateNodes.filter((n) => n.hasText);
    if (nodesWithText.length < 2) {
      return rawSvg;
    }

    const nodes = candidateNodes;

    // Helper: find which diagram node an endpoint (px, py) attaches to
    const findAttachedNode = (px: number, py: number, excludeId?: number): NodeBox | null => {
      // Priority 1: Strictly inside a node box (smallest area wins)
      const inside = nodes
        .filter((n) => n.id !== excludeId && pointInsideBox(px, py, n, 1))
        .sort((a, b) => a.w * a.h - b.w * b.h);
      if (inside.length > 0) return inside[0];

      // Priority 2: Close to a node box border (within 22px snap radius)
      let best: NodeBox | null = null;
      let bestDist = 22;
      for (const n of nodes) {
        if (n.id === excludeId) continue;
        const d = distPointToBox(px, py, n);
        if (d <= bestDist) {
          bestDist = d;
          best = n;
        }
      }
      return best;
    };

    // 3. Snap & clip <line> elements cleanly to outer box borders
    let result = trimmed.replace(/<line\b[^>]*\/?>/gi, (tag, offset) => {
      if (isInRanges(offset, excluded)) return tag;
      if (getAttr(tag, "transform")) return tag;

      const x1 = getNumAttr(tag, "x1");
      const y1 = getNumAttr(tag, "y1");
      const x2 = getNumAttr(tag, "x2");
      const y2 = getNumAttr(tag, "y2");
      if (!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(x2) || !Number.isFinite(y2)) {
        return tag;
      }

      const hasMarkerStart = Boolean(getAttr(tag, "marker-start"));
      const hasMarkerEnd = Boolean(getAttr(tag, "marker-end"));

      const node1 = findAttachedNode(x1, y1);
      const node2 = findAttachedNode(x2, y2, node1?.id);

      // Case A: Connects two distinct diagram nodes -> exact center-to-center border clip
      if (node1 && node2 && node1.id !== node2.id) {
        const p1 = clipFromNodeCenter(node1, node2.cx, node2.cy, hasMarkerStart ? 2 : 0);
        const p2 = clipFromNodeCenter(node2, node1.cx, node1.cy, hasMarkerEnd ? 2 : 0);
        let updated = setNumAttr(tag, "x1", p1.x);
        updated = setNumAttr(updated, "y1", p1.y);
        updated = setNumAttr(updated, "x2", p2.x);
        updated = setNumAttr(updated, "y2", p2.y);
        return updated;
      }

      // Case B: One endpoint is inside a diagram node (e.g., stabbed into text or connected to a trunk line)
      if (node1 && !node2 && pointInsideBox(x1, y1, node1, -1)) {
        const p1 = clipFromNodeCenter(node1, x2, y2, hasMarkerStart ? 2 : 0);
        let updated = setNumAttr(tag, "x1", p1.x);
        updated = setNumAttr(updated, "y1", p1.y);
        return updated;
      }
      if (node2 && !node1 && pointInsideBox(x2, y2, node2, -1)) {
        const p2 = clipFromNodeCenter(node2, x1, y1, hasMarkerEnd ? 2 : 0);
        let updated = setNumAttr(tag, "x2", p2.x);
        updated = setNumAttr(updated, "y2", p2.y);
        return updated;
      }

      return tag;
    });

    // 4. Also snap & clip simple 2-point straight <path d="M x1 y1 L x2 y2"> connectors
    const excludedAfterLine = maskExcludedRanges(result);
    result = result.replace(/<path\b[^>]*\/?>/gi, (tag, offset) => {
      if (isInRanges(offset, excludedAfterLine)) return tag;
      if (getAttr(tag, "transform")) return tag;
      const d = getAttr(tag, "d");
      if (!d) return tag;
      const m = d
        .trim()
        .match(/^M\s*([-\d.]+)[\s,]+([-\d.]+)\s*L\s*([-\d.]+)[\s,]+([-\d.]+)\s*$/i);
      if (!m) return tag;
      const x1 = parseFloat(m[1]);
      const y1 = parseFloat(m[2]);
      const x2 = parseFloat(m[3]);
      const y2 = parseFloat(m[4]);
      if (![x1, y1, x2, y2].every(Number.isFinite)) return tag;

      const hasMarkerStart = Boolean(getAttr(tag, "marker-start"));
      const hasMarkerEnd = Boolean(getAttr(tag, "marker-end"));
      const node1 = findAttachedNode(x1, y1);
      const node2 = findAttachedNode(x2, y2, node1?.id);

      if (node1 && node2 && node1.id !== node2.id) {
        const p1 = clipFromNodeCenter(node1, node2.cx, node2.cy, hasMarkerStart ? 2 : 0);
        const p2 = clipFromNodeCenter(node2, node1.cx, node1.cy, hasMarkerEnd ? 2 : 0);
        const newD = `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} L ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
        return tag.replace(/(\bd\s*=\s*)(?:"[^"]*"|'[^']*')/i, `$1"${newD}"`);
      }
      return tag;
    });

    // 5. Paint-order (Z-order) safeguard: place top-level connector lines/paths
    //    immediately after <defs>/<style> and background <rect>, BEFORE node boxes & text.
    const svgOpenMatch = result.match(/^([\s\S]*?<svg\b[^>]*>)([\s\S]*)(<\/svg>[\s\S]*)$/i);
    if (svgOpenMatch) {
      const [, prefix, inner, suffix] = svgOpenMatch;
      const tokens = splitTopLevelSvgElements(inner);

      const headerTokens: string[] = [];
      const connectorTokens: string[] = [];
      const bodyTokens: string[] = [];

      let seenBody = false;

      for (const tok of tokens) {
        const t = tok.trim();
        if (!t) {
          if (!seenBody) headerTokens.push(tok);
          else bodyTokens.push(tok);
          continue;
        }

        // Keep <defs>, <style>, <title>, <desc>, and full-canvas background <rect> in header layer
        if (/^<(defs|style|title|desc)\b/i.test(t) || t.startsWith("<!--")) {
          if (!seenBody) headerTokens.push(tok);
          else bodyTokens.push(tok);
          continue;
        }

        if (!seenBody && /^<rect\b/i.test(t)) {
          const rw = getNumAttr(t, "width");
          const rh = getNumAttr(t, "height");
          if (rw >= vb.w * 0.80 && rh >= vb.h * 0.80) {
            headerTokens.push(tok);
            continue;
          }
        }

        const isLineConnector = /^<line\b/i.test(t);
        const isPathConnector =
          /^<(path|polyline)\b/i.test(t) && !isOpaqueFill(getAttr(t, "fill"));

        if (isLineConnector || isPathConnector) {
          connectorTokens.push(tok);
        } else {
          seenBody = true;
          bodyTokens.push(tok);
        }
      }

      if (connectorTokens.length > 0 && bodyTokens.length > 0) {
        result = `${prefix}${headerTokens.join("")}\n${connectorTokens.join("\n")}\n${bodyTokens.join("")}${suffix}`;
      }
    }

    return result;
  } catch {
    return rawSvg;
  }
}
