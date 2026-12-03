import { adaptAnalysisPassage } from './project.js';
import { normalizeAnalysisPresentation, MAX_CANVAS_COLUMNS, MAX_CANVAS_ROW } from './presentation.js';

export const CANVAS_CELL_WIDTH = 24;
export const CANVAS_ROW_HEIGHT = 52;
export const CANVAS_WORD_HEIGHT = 38;
export const SEMANTIC_DROP_SLOTS = Object.freeze([
  { kind: 'anchor', label: 'Discourse cue', column: 0, width: 4 },
  { kind: 'role', role: 'subject', label: 'Subject', column: 5, width: 8 },
  { kind: 'role', role: 'predicate', label: 'Predicate', column: 14, width: 8 },
  { kind: 'role', role: 'object', label: 'Object', column: 23, width: 8 },
]);

function presentationIds(project) {
  return [...adaptAnalysisPassage(project.passage).tokens.map(token => token.id),
    ...(project.recoveredElements ?? []).map(item => item.id)];
}

/** Build source-ordered runs for propositions and words that are not yet assigned. */
function collectCanvasBlocks(project, tokens) {
  const assigned = new Map(project.propositions.flatMap(proposition => proposition.tokenIds.map(id => [id, proposition])));
  const blocks = [];
  const propositionBlocks = new Map();
  for (const token of tokens) {
    const proposition = assigned.get(token.id);
    if (proposition) {
      const existing = propositionBlocks.get(proposition.id);
      if (existing) existing.tokens.push(token);
      else {
        const block = { id: proposition.id, kind: 'proposition', proposition, tokens: [token] };
        propositionBlocks.set(proposition.id, block); blocks.push(block);
      }
      continue;
    }
    const previous = blocks.at(-1);
    const id = previous?.kind === 'source' ? previous.id : `source:${token.id}`;
    if (previous?.id === id) previous.tokens.push(token);
    else blocks.push({ id, kind: 'source', proposition: null, tokens: [token] });
  }
  for (const proposition of project.propositions.filter(item => !item.tokenIds.length)) {
    blocks.push({ id: proposition.id, kind: 'proposition', proposition, tokens: [] });
  }
  return blocks;
}

function wordCellWidth(token, columns, tokenWidths) {
  const measured = tokenWidths[token.id] ?? Array.from(token.text).length * 12 + 26;
  return Math.min(columns, Math.max(2, Math.ceil(measured / CANVAS_CELL_WIDTH)));
}

function cellsOverlap(a, b) {
  return a.row === b.row && a.column < b.column + b.width && b.column < a.column + a.width;
}

/** Move collisions forward deterministically rather than allowing overlapping words. */
function findAvailableWordCell(point, occupied, columns) {
  let candidate = { ...point, column: Math.min(point.column, columns - point.width) };
  if (candidate.row > MAX_CANVAS_ROW) throw new Error('This word placement exceeds the canvas row limit.');
  while (occupied.some(other => cellsOverlap(candidate, other))) {
    candidate.column += 1;
    if (candidate.column + candidate.width > columns) candidate = { ...candidate, column: 0, row: candidate.row + 1 };
    if (candidate.row > MAX_CANVAS_ROW) throw new Error('This word placement exceeds the canvas row limit.');
  }
  return candidate;
}

function semanticWordPlacements(project, block, presentation, tokenWidths) {
  if (block.kind !== 'proposition') return {};
  const placements = {};
  const placeTokens = (tokenIds, column, row) => {
    let cursor = column;
    for (const tokenId of tokenIds.filter(id => block.tokens.some(token => token.id === id))) {
      if (!placements[tokenId]) placements[tokenId] = { column: cursor, row };
      const token = block.tokens.find(item => item.id === tokenId);
      cursor += wordCellWidth(token, presentation.columns, tokenWidths);
    }
  };
  let anchorColumn = 0;
  for (const anchor of block.proposition.anchors ?? []) {
    placeTokens([anchor.tokenId], anchorColumn, 0);
    const token = block.tokens.find(item => item.id === anchor.tokenId);
    if (token) anchorColumn += wordCellWidth(token, presentation.columns, tokenWidths);
  }
  for (const assertion of block.proposition.constituentRoles ?? []) {
    const slot = SEMANTIC_DROP_SLOTS.find(item => item.role === assertion.role);
    const constituent = project.constituents.find(item => item.id === assertion.constituentId);
    if (slot && constituent && assertion.realization === 'explicit') placeTokens(constituent.tokenIds, slot.column, 0);
  }
  // Accepted dependencies render beneath and slightly right of their governor.
  for (let pass = 0; pass < (project.dependencies?.length ?? 0) + 1; pass += 1) {
    for (const dependency of project.dependencies ?? []) {
      if (dependency.propositionId !== block.id || !dependency.targetId) continue;
      const dependent = project.constituents.find(item => item.id === dependency.modifierId);
      const governor = project.constituents.find(item => item.id === dependency.targetId);
      const governorTokenId = governor?.tokenIds.find(id => block.tokens.some(token => token.id === id));
      const governorPoint = presentation.words[governorTokenId] ?? placements[governorTokenId];
      if (dependent && governorPoint) {
        const inline = presentation.dependencyModes[dependency.id] === 'inline';
        const governorToken = block.tokens.find(item => item.id === governorTokenId);
        const siblingIndex = (project.dependencies ?? []).filter(item => item.propositionId === block.id
          && item.targetId === dependency.targetId && presentation.dependencyModes[item.id] !== 'inline')
          .findIndex(item => item.id === dependency.id);
        placeTokens(dependent.tokenIds, inline
          ? governorPoint.column + wordCellWidth(governorToken, presentation.columns, tokenWidths)
          : governorPoint.column + 1, inline ? governorPoint.row : governorPoint.row + Math.max(1, siblingIndex + 1));
      }
    }
  }
  return placements;
}

function arrangeBlockWords(block, presentation, tokenWidths, reserved = null, semanticWords = {}) {
  const placed = reserved ? [reserved] : [];
  let cursor = { column: 0, row: block.kind === 'proposition' ? 1 : 0 };
  // Explicit placements take priority over default source-order flow.
  const ordered = [...block.tokens].sort((a, b) => Number(Boolean(presentation.words[b.id] ?? semanticWords[b.id]))
    - Number(Boolean(presentation.words[a.id] ?? semanticWords[a.id])));
  for (const token of ordered) {
    if (token.id === reserved?.tokenId) continue;
    const width = wordCellWidth(token, presentation.columns, tokenWidths);
    const saved = presentation.words[token.id] ?? semanticWords[token.id];
    let point = saved ?? { column: block.rtl ? presentation.columns - cursor.column - width : cursor.column, row: cursor.row };
    if (saved) point = { ...point, column: Math.min(point.column, presentation.columns - width) };
    if (point.column < 0 || point.column + width > presentation.columns) point = { column: block.rtl ? presentation.columns - width : 0, row: point.row + 1 };
    const placement = findAvailableWordCell({ ...point, width, tokenId: token.id }, placed, presentation.columns);
    placed.push(placement);
    if (!saved) cursor = { column: block.rtl ? presentation.columns - placement.column : placement.column + width, row: placement.row };
  }
  const byId = new Map(placed.map(point => [point.tokenId, point]));
  return block.tokens.map(token => ({ ...token, ...byId.get(token.id) }));
}

/** Derive a grid, group bracket lanes, and integrated relationship anchors.
 * @param {object} project Validated analysis document.
 * @param {{tokenWidths?:object}} [options] Measured pixel widths supplied by the renderer.
 * @returns {object} Pure geometry; token order and semantic membership remain unchanged.
 */
export function computeAnalysisCanvas(project, { tokenWidths = {} } = {}) {
  const unit = adaptAnalysisPassage(project.passage);
  const presentation = normalizeAnalysisPresentation(project.layout, presentationIds(project));
  const groups = project.groups.map(group => ({ ...group,
    start: project.propositions.findIndex(item => item.id === group.propositionIds[0]),
    end: project.propositions.findIndex(item => item.id === group.propositionIds.at(-1)) }));
  for (const group of groups) group.depth = groups.filter(other => other.id !== group.id && other.start <= group.start && other.end >= group.end).length;
  const collapsedIds = new Set(presentation.collapsedGroupIds);
  const activeCollapsedGroups = groups.filter(group => collapsedIds.has(group.id)
    && !groups.some(ancestor => ancestor.id !== group.id && collapsedIds.has(ancestor.id)
      && ancestor.start <= group.start && ancestor.end >= group.end));
  const collapsedByProposition = new Map();
  for (const group of activeCollapsedGroups) for (const id of group.propositionIds) collapsedByProposition.set(id, group);
  for (const group of groups) group.hidden = activeCollapsedGroups.some(ancestor => ancestor.id !== group.id
    && ancestor.start <= group.start && ancestor.end >= group.end);
  const gutter = Math.max(110, 90 + groups.reduce((max, group) => Math.max(max, group.depth + 1), 0) * 24);
  const blocks = collectCanvasBlocks(project, unit.tokens);
  for (const recovered of project.recoveredElements ?? []) {
    const block = blocks.find(item => item.id === recovered.propositionId);
    if (block) block.tokens.push({ id: recovered.id, text: recovered.label, language: unit.source.language,
      isRecovered: true, constituentId: recovered.constituentId, sourceTokenId: recovered.sourceTokenId });
  }
  let cursorY = 36;
  for (const block of blocks) {
    const collapsedGroup = collapsedByProposition.get(block.id);
    block.hidden = Boolean(collapsedGroup && collapsedGroup.propositionIds[0] !== block.id);
    block.collapsedGroupId = collapsedGroup?.propositionIds[0] === block.id ? collapsedGroup.id : null;
    block.rtl = /^(hbo|he|arc)(-|$)/.test(unit.source.language);
    block.starts = groups.filter(group => group.propositionIds[0] === block.id).sort((a, b) => a.depth - b.depth);
    block.relations = project.relations.filter(relation => {
      const sourceGroup = project.groups.find(group => group.id === relation.from);
      return (sourceGroup?.propositionIds[0] ?? relation.from) === block.id;
    });
    block.top = cursorY;
    if (block.hidden) {
      block.headingY = cursorY;
      block.wordY = cursorY;
      block.words = [];
      block.bottom = cursorY;
      continue;
    }
    block.headingY = cursorY + block.starts.length * 30;
    block.wordY = block.headingY + 52 + (block.relations.length ? 34 : 0);
    block.words = block.collapsedGroupId ? [] : arrangeBlockWords(block, presentation, tokenWidths, null,
      semanticWordPlacements(project, block, presentation, tokenWidths));
    const endingGroups = groups.filter(group => group.propositionIds.at(-1) === block.id).length;
    block.bottom = block.collapsedGroupId ? block.wordY + 28
      : block.wordY + (Math.max(0, ...block.words.map(word => word.row)) + 1) * CANVAS_ROW_HEIGHT + 16 + endingGroups * 6;
    cursorY = block.bottom + 20;
  }
  const byId = new Map(blocks.map(block => [block.id, block]));
  for (const group of activeCollapsedGroups) {
    const representative = byId.get(group.propositionIds[0]);
    for (const id of group.propositionIds.slice(1)) {
      const block = byId.get(id);
      if (block) Object.assign(block, { top: representative.top, headingY: representative.headingY,
        wordY: representative.wordY, bottom: representative.bottom });
    }
  }
  for (const group of groups) {
    const first = byId.get(group.propositionIds[0]);
    const last = byId.get(group.propositionIds.at(-1));
    group.x = 28 + group.depth * 24;
    group.top = first.top + first.starts.findIndex(item => item.id === group.id) * 30 + 12;
    const sharedEndAncestors = groups.filter(other => other.end === group.end && other.depth < group.depth).length;
    group.bottom = last.bottom - 8 - sharedEndAncestors * 6;
    group.collapsed = collapsedIds.has(group.id);
  }
  return { unit, presentation, gutter, blocks, groups,
    width: gutter + presentation.columns * CANVAS_CELL_WIDTH + 48, height: Math.max(580, cursorY + 100) };
}

/** Place one word at a snapped grid cell in its current proposition/source run.
 * Stationary words always retain their cells; only the dropped word may be nudged
 * forward to clear a collision. Layout never reassigns words.
 * @param {object} project Current analysis.
 * @param {{tokenId:string,column:number,row:number}} input Requested local grid position.
 * @param {{tokenWidths?:object}} [options] Same widths used by the renderer.
 * @returns {object} New project, retaining source and semantic collections.
 */
export function placeAnalysisCanvasWord(project, { tokenId, column, row }, { tokenWidths = {} } = {}) {
  if (!Number.isInteger(column) || !Number.isInteger(row) || column < 0 || row < 0 || row > MAX_CANVAS_ROW) throw new Error('Choose a valid grid position.');
  const canvas = computeAnalysisCanvas(project, { tokenWidths });
  const block = canvas.blocks.find(item => item.tokens.some(token => token.id === tokenId));
  if (!block) throw new Error('The moved word does not belong to this passage.');
  const token = block.tokens.find(item => item.id === tokenId);
  const width = wordCellWidth(token, canvas.presentation.columns, tokenWidths);
  const requested = { tokenId, column: Math.min(column, canvas.presentation.columns - width), row, width };
  const occupied = block.words.filter(word => word.id !== tokenId)
    .map(word => ({ tokenId: word.id, column: word.column, row: word.row, width: word.width }));
  const placed = findAvailableWordCell(requested, occupied, canvas.presentation.columns);
  // Persist the current geometry before changing one word. A drop must never bump
  // or reorder a word the user did not move.
  const words = { ...canvas.presentation.words,
    ...Object.fromEntries(block.words.map(word => [word.id, { column: word.column, row: word.row }])),
    [tokenId]: { column: placed.column, row: placed.row } };
  return { ...project, layout: { ...canvas.presentation, words } };
}

/** Move explicitly selected words as one visual block without changing their semantic attachments. */
export function moveAnalysisCanvasWords(project, { tokenIds, columnDelta, rowDelta }, { tokenWidths = {} } = {}) {
  if (!Array.isArray(tokenIds) || tokenIds.length < 2 || new Set(tokenIds).size !== tokenIds.length) {
    throw new Error('Select at least two distinct words to move as a block.');
  }
  const canvas = computeAnalysisCanvas(project, { tokenWidths });
  const containing = canvas.blocks.filter(block => tokenIds.every(id => block.words.some(word => word.id === id)));
  if (containing.length !== 1) throw new Error('Selected block movement requires words in one proposition or source run.');
  const selected = containing[0].words.filter(word => tokenIds.includes(word.id));
  const minColumn = Math.min(...selected.map(word => word.column));
  const maxColumn = Math.max(...selected.map(word => word.column + word.width));
  const minRow = Math.min(...selected.map(word => word.row));
  const maxRow = Math.max(...selected.map(word => word.row));
  const dx = Math.max(-minColumn, Math.min(canvas.presentation.columns - maxColumn, columnDelta));
  const dy = Math.max(-minRow, Math.min(MAX_CANVAS_ROW - maxRow, rowDelta));
  const words = { ...canvas.presentation.words,
    ...Object.fromEntries(containing[0].words.map(word => [word.id, { column: word.column, row: word.row }])),
    ...Object.fromEntries(selected.map(word => [word.id, { column: word.column + dx, row: word.row + dy }])) };
  return { ...project, layout: { ...canvas.presentation, words } };
}

/** Translate every word in a discourse group by one bounded grid delta.
 * Relative geometry, semantic membership, nesting, and collapsed state are preserved.
 */
export function moveAnalysisCanvasGroup(project, { groupId, columnDelta, rowDelta }, { tokenWidths = {} } = {}) {
  if (!Number.isInteger(columnDelta) || !Number.isInteger(rowDelta) || (!columnDelta && !rowDelta)) {
    throw new Error('Choose a nonzero whole-cell group movement.');
  }
  const group = project.groups.find(item => item.id === groupId);
  if (!group) throw new Error('Choose a known discourse group.');
  const tokenIds = presentationIds(project);
  const presentation = normalizeAnalysisPresentation(project.layout, tokenIds);
  // Measure the full structure even when this group or one of its ancestors is collapsed.
  const expanded = { ...project, layout: { ...presentation, collapsedGroupIds: [] } };
  const canvas = computeAnalysisCanvas(expanded, { tokenWidths });
  const memberIds = new Set(group.propositionIds);
  const words = canvas.blocks.filter(block => memberIds.has(block.id)).flatMap(block => block.words);
  if (!words.length) throw new Error('The discourse group has no movable words.');
  const minimumColumn = Math.min(...words.map(word => word.column));
  const maximumColumn = Math.max(...words.map(word => word.column + word.width));
  const minimumRow = Math.min(...words.map(word => word.row));
  const maximumRow = Math.max(...words.map(word => word.row));
  const dx = Math.max(-minimumColumn, Math.min(canvas.presentation.columns - maximumColumn, columnDelta));
  const dy = Math.max(-minimumRow, Math.min(MAX_CANVAS_ROW - maximumRow, rowDelta));
  if (!dx && !dy) return project;
  const moved = Object.fromEntries(words.map(word => [word.id, { column: word.column + dx, row: word.row + dy }]));
  return { ...project, layout: { ...presentation, words: { ...presentation.words, ...moved } } };
}

/** Reset visual placement without deleting any analysis. */
export function resetAnalysisCanvas(project) {
  return { ...project, layout: { columns: project.layout?.columns ?? 36, words: {},
    collapsedGroupIds: [...(project.layout?.collapsedGroupIds ?? [])], dependencyModes: { ...(project.layout?.dependencyModes ?? {}) } } };
}

/** Store only the visual treatment of an accepted dependency; semantics remain in the dependency assertion. */
export function setAnalysisDependencyPresentation(project, dependencyId, mode) {
  if (!(project.dependencies ?? []).some(item => item.id === dependencyId)) throw new Error('Choose a known syntactic dependency.');
  if (!['inline', 'indented'].includes(mode)) throw new Error('Choose inline or indented dependency presentation.');
  const tokenIds = presentationIds(project);
  const presentation = normalizeAnalysisPresentation(project.layout, tokenIds);
  return { ...project, layout: { ...presentation, dependencyModes: { ...presentation.dependencyModes, [dependencyId]: mode } } };
}

/** Grow the horizontal grid without changing any word coordinates or semantics. */
export function widenAnalysisCanvas(project, additionalColumns = 12) {
  if (!Number.isInteger(additionalColumns) || additionalColumns < 1) throw new Error('Choose a positive canvas extension.');
  const tokenIds = presentationIds(project);
  const presentation = normalizeAnalysisPresentation(project.layout, tokenIds);
  const columns = Math.min(MAX_CANVAS_COLUMNS, presentation.columns + additionalColumns);
  if (columns === presentation.columns) throw new Error('The canvas has reached its maximum supported width.');
  return { ...project, layout: { ...presentation, columns } };
}

/** Collapse or reopen a discourse group without changing semantic entities or word coordinates. */
export function setAnalysisGroupCollapsed(project, groupId, collapsed) {
  if (!project.groups.some(group => group.id === groupId)) throw new Error('Choose a known discourse group.');
  if (typeof collapsed !== 'boolean') throw new Error('Collapsed state must be true or false.');
  const tokenIds = presentationIds(project);
  const presentation = normalizeAnalysisPresentation(project.layout, tokenIds);
  const ids = new Set(presentation.collapsedGroupIds);
  if (collapsed) ids.add(groupId); else ids.delete(groupId);
  return { ...project, layout: { ...presentation, collapsedGroupIds: [...ids] } };
}
