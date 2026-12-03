import { createAnalysisProject, adaptAnalysisPassage, addAnalysisProposition, addAnalysisGroup, addAnalysisRelation, applyAnalysisSemanticDrop,
  restoreAnalysisProject, removeAnalysisGroup } from '../docs/js/core/project.js';
import { createPracticePassage } from '../docs/js/core/practice-passages.js';
import { computeAnalysisCanvas, placeAnalysisCanvasWord, moveAnalysisCanvasWords, moveAnalysisCanvasGroup, resetAnalysisCanvas, widenAnalysisCanvas,
  setAnalysisGroupCollapsed, setAnalysisDependencyPresentation } from '../docs/js/core/canvas-layout.js';

const createProject = language => createAnalysisProject({ id: 'test', name: 'Grid', passage: createPracticePassage(language) });
const wordIds = project => adaptAnalysisPassage(project.passage).tokens.map(token => token.id);

function expectNoOverlaps(canvas) {
  for (const block of canvas.blocks) {
    for (const word of block.words) {
      expect(word.column).toBeGreaterThanOrEqual(0);
      expect(word.column + word.width).toBeLessThanOrEqual(canvas.presentation.columns);
      for (const other of block.words.filter(item => item.id !== word.id && item.row === word.row)) {
        expect(word.column + word.width <= other.column || other.column + other.width <= word.column).toBe(true);
      }
    }
  }
}

test('all source words appear on the canvas before propositions exist', () => {
  const project = createProject();
  const model = computeAnalysisCanvas(project);
  expect(model.blocks).toHaveLength(1);
  expect(model.blocks[0].kind).toBe('source');
  expect(model.blocks[0].words.map(word => word.id)).toEqual(wordIds(project));
  expectNoOverlaps(model);
});

test('grid placement is immutable presentation data, not a change to text or semantics', () => {
  let project = createProject();
  const ids = wordIds(project);
  project = addAnalysisProposition(project, { id: 'p', tokenIds: ids.slice(0, 3) });
  const original = structuredClone(project);
  const moved = placeAnalysisCanvasWord(project, { tokenId: ids[0], column: 12, row: 2 });
  expect(project).toEqual(original);
  expect(moved.passage).toEqual(project.passage);
  expect(moved.propositions).toEqual(project.propositions);
  expect(moved.groups).toEqual(project.groups);
  expect(moved.relations).toEqual(project.relations);
  expect(moved.layout.words[ids[0]]).toEqual({ column: 12, row: 2 });
});

test('accepted anchors, grammatical functions, and dependencies derive sparse sentence-flow positions', () => {
  let project = createProject();
  const ids = wordIds(project).slice(0, 6);
  project = addAnalysisProposition(project, { id: 'p', tokenIds: ids });
  project = applyAnalysisSemanticDrop(project, { propositionId: 'p', tokenId: ids[0], target: { kind: 'anchor' } });
  project = applyAnalysisSemanticDrop(project, { propositionId: 'p', tokenId: ids[1],
    target: { kind: 'role', role: 'subject' }, constituentId: 'subject' });
  project = applyAnalysisSemanticDrop(project, { propositionId: 'p', tokenId: ids[2],
    target: { kind: 'role', role: 'predicate' }, constituentId: 'predicate' });
  project = applyAnalysisSemanticDrop(project, { propositionId: 'p', tokenId: ids[3],
    target: { kind: 'dependency', governorTokenId: ids[2] }, constituentId: 'dependent',
    governorConstituentId: 'unused', dependencyId: 'dependency', phraseConstituentId: 'predicate-phrase' });
  const words = computeAnalysisCanvas(project).blocks[0].words;
  const point = id => words.find(word => word.id === id);
  expect(point(ids[0])).toMatchObject({ column: 0, row: 0 });
  expect(point(ids[1])).toMatchObject({ column: 5, row: 0 });
  expect(point(ids[2])).toMatchObject({ column: 14, row: 0 });
  expect(point(ids[3])).toMatchObject({ column: 15, row: 1 });
  expect(project.layout).toBeUndefined();
  expectNoOverlaps(computeAnalysisCanvas(project));
});

test('inline phrase composition remains independent from its higher indented attachment', () => {
  let project = createProject();
  const ids = wordIds(project).slice(0, 4);
  project = addAnalysisProposition(project, { id: 'p', tokenIds: ids });
  project = applyAnalysisSemanticDrop(project, { propositionId: 'p', tokenId: ids[1],
    target: { kind: 'dependency', governorTokenId: ids[0], mode: 'inline' }, constituentId: 'determiner',
    governorConstituentId: 'preposition', dependencyId: 'internal-1', phraseConstituentId: 'phrase-1' });
  project = setAnalysisDependencyPresentation(project, 'internal-1', 'inline');
  project = applyAnalysisSemanticDrop(project, { propositionId: 'p', tokenId: ids[2],
    target: { kind: 'dependency', governorTokenId: ids[1], mode: 'inline' }, constituentId: 'noun',
    governorConstituentId: 'unused', dependencyId: 'internal-2', phraseConstituentId: 'phrase-2' });
  project = setAnalysisDependencyPresentation(project, 'internal-2', 'inline');
  project = applyAnalysisSemanticDrop(project, { propositionId: 'p', tokenId: ids[0],
    target: { kind: 'dependency', governorTokenId: ids[3], mode: 'indented' }, constituentId: 'unused-2',
    governorConstituentId: 'predicate', dependencyId: 'external', phraseConstituentId: 'unused-phrase' });
  project = setAnalysisDependencyPresentation(project, 'external', 'indented');
  expect(project.dependencies.map(item => item.id)).toEqual(['internal-1', 'internal-2', 'external']);
  const words = computeAnalysisCanvas(project).blocks[0].words;
  expect(words.find(item => item.id === ids[0]).row).toBe(words.find(item => item.id === ids[1]).row);
  expect(words.find(item => item.id === ids[1]).row).toBe(words.find(item => item.id === ids[2]).row);
  expect(project.layout.dependencyModes).toEqual({ 'internal-1': 'inline', 'internal-2': 'inline', external: 'indented' });
  expect(restoreAnalysisProject(JSON.parse(JSON.stringify(project)))).toEqual(project);
});

test('dropping onto occupied cells moves only the dragged word and never bumps stationary words', () => {
  const project = createProject();
  const model = computeAnalysisCanvas(project);
  const [first, second] = model.blocks[0].words;
  const moved = placeAnalysisCanvasWord(project, { tokenId: first.id, column: second.column, row: second.row });
  const next = computeAnalysisCanvas(moved);
  const nextFirst = next.blocks[0].words.find(word => word.id === first.id);
  const nextSecond = next.blocks[0].words.find(word => word.id === second.id);
  expect(nextSecond).toMatchObject({ column: second.column, row: second.row });
  expect(nextFirst).not.toMatchObject({ column: second.column, row: second.row });
  expect(next.blocks[0].words.map(word => word.id)).toEqual(wordIds(project));
  expectNoOverlaps(next);
});

test('expanding a proposition shifts following blocks and their bracket endpoints', () => {
  let project = createProject();
  const ids = wordIds(project);
  project = addAnalysisProposition(project, { id: 'p1', tokenIds: ids.slice(0, 3) });
  project = addAnalysisProposition(project, { id: 'p2', tokenIds: ids.slice(3, 6) });
  project = addAnalysisGroup(project, { id: 'g', propositionIds: ['p1', 'p2'] });
  project = addAnalysisRelation(project, { id: 'r', from: 'p1', to: 'p2', label: 'elicits' });
  const before = computeAnalysisCanvas(project);
  const after = computeAnalysisCanvas(placeAnalysisCanvasWord(project, { tokenId: ids[0], column: 4, row: 4 }));
  expect(after.blocks[1].top).toBeGreaterThan(before.blocks[1].top);
  expect(after.groups[0].bottom).toBeGreaterThan(before.groups[0].bottom);
  expect(after.blocks[0].relations[0]).toEqual(project.relations[0]);
  expect(after.blocks[0].bottom).toBeLessThan(after.blocks[1].top);
});

test('collapsing and reopening a group preserves semantics and saved word positions', () => {
  let project = createProject();
  const ids = wordIds(project);
  project = addAnalysisProposition(project, { id: 'p1', tokenIds: ids.slice(0, 3) });
  project = addAnalysisProposition(project, { id: 'p2', tokenIds: ids.slice(3, 6) });
  project = addAnalysisGroup(project, { id: 'g', propositionIds: ['p1', 'p2'], label: 'Subordinate material' });
  project = placeAnalysisCanvasWord(project, { tokenId: ids[0], column: 9, row: 2 });
  const semanticSnapshot = structuredClone({ propositions: project.propositions, groups: project.groups, relations: project.relations });
  const collapsed = setAnalysisGroupCollapsed(project, 'g', true);
  const collapsedCanvas = computeAnalysisCanvas(collapsed);
  expect(collapsed.layout.words).toEqual(project.layout.words);
  expect(collapsedCanvas.groups.find(group => group.id === 'g').collapsed).toBe(true);
  expect(collapsedCanvas.blocks.filter(block => block.hidden).map(block => block.id)).toContain('p2');
  expect(collapsedCanvas.blocks.find(block => block.id === 'p1').words).toEqual([]);
  const reopened = setAnalysisGroupCollapsed(collapsed, 'g', false);
  expect({ propositions: reopened.propositions, groups: reopened.groups, relations: reopened.relations }).toEqual(semanticSnapshot);
  expect(computeAnalysisCanvas(reopened).blocks.find(block => block.id === 'p1').words.map(word => word.id)).toEqual(ids.slice(0, 3));
  expect(reopened.layout.words).toEqual(project.layout.words);
  expect(restoreAnalysisProject(JSON.parse(JSON.stringify(collapsed)))).toEqual(collapsed);
});

test('moving a nested group translates every member coherently while preserving semantics and collapse', () => {
  let project = createProject();
  const ids = wordIds(project);
  project = addAnalysisProposition(project, { id: 'p1', tokenIds: ids.slice(0, 2) });
  project = addAnalysisProposition(project, { id: 'p2', tokenIds: ids.slice(2, 4) });
  project = addAnalysisProposition(project, { id: 'p3', tokenIds: ids.slice(4, 6) });
  project = addAnalysisGroup(project, { id: 'inner', propositionIds: ['p1', 'p2'], label: 'Inner' });
  project = addAnalysisGroup(project, { id: 'outer', propositionIds: ['p1', 'p2', 'p3'], label: 'Outer' });
  project = placeAnalysisCanvasWord(project, { tokenId: ids[0], column: 5, row: 2 });
  project = setAnalysisGroupCollapsed(project, 'outer', true);
  const before = computeAnalysisCanvas({ ...project, layout: { ...project.layout, collapsedGroupIds: [] } });
  const semantics = structuredClone({ propositions: project.propositions, groups: project.groups, relations: project.relations });
  const moved = moveAnalysisCanvasGroup(project, { groupId: 'outer', columnDelta: 3, rowDelta: 2 });
  const after = computeAnalysisCanvas({ ...moved, layout: { ...moved.layout, collapsedGroupIds: [] } });
  for (const id of ids.slice(0, 6)) {
    const original = before.blocks.flatMap(block => block.words).find(word => word.id === id);
    const translated = after.blocks.flatMap(block => block.words).find(word => word.id === id);
    expect(translated.column - original.column).toBe(3);
    expect(translated.row - original.row).toBe(2);
  }
  expect({ propositions: moved.propositions, groups: moved.groups, relations: moved.relations }).toEqual(semantics);
  expect(moved.layout.collapsedGroupIds).toEqual(['outer']);
  expect(restoreAnalysisProject(JSON.parse(JSON.stringify(moved)))).toEqual(moved);
});

test('group movement is uniformly constrained to canvas bounds', () => {
  let project = createProject();
  const ids = wordIds(project);
  project = addAnalysisProposition(project, { id: 'p1', tokenIds: ids.slice(0, 2) });
  project = addAnalysisProposition(project, { id: 'p2', tokenIds: ids.slice(2, 4) });
  project = addAnalysisGroup(project, { id: 'g', propositionIds: ['p1', 'p2'] });
  const moved = moveAnalysisCanvasGroup(project, { groupId: 'g', columnDelta: -100, rowDelta: 300 });
  const words = computeAnalysisCanvas(moved).blocks.flatMap(block => block.words).filter(word => ids.slice(0, 4).includes(word.id));
  expect(Math.min(...words.map(word => word.column))).toBe(0);
  expect(Math.max(...words.map(word => word.row))).toBe(255);
  expect(() => moveAnalysisCanvasGroup(project, { groupId: 'missing', columnDelta: 1, rowDelta: 0 })).toThrow(/known/);
  expect(() => moveAnalysisCanvasGroup(project, { groupId: 'g', columnDelta: 0, rowDelta: 0 })).toThrow(/nonzero/);
});

test('collapsed state rejects unknown groups and is removed when its group is deleted', () => {
  let project = createProject();
  const ids = wordIds(project);
  project = addAnalysisProposition(project, { id: 'p1', tokenIds: ids.slice(0, 2) });
  project = addAnalysisProposition(project, { id: 'p2', tokenIds: ids.slice(2, 4) });
  project = addAnalysisGroup(project, { id: 'g', propositionIds: ['p1', 'p2'] });
  expect(() => setAnalysisGroupCollapsed(project, 'missing', true)).toThrow(/known/);
  const collapsed = setAnalysisGroupCollapsed(project, 'g', true);
  expect(() => restoreAnalysisProject({ ...collapsed, layout: { ...collapsed.layout, collapsedGroupIds: ['missing'] } })).toThrow(/known/);
  const withoutGroup = removeAnalysisGroup(collapsed, 'g');
  expect(withoutGroup.layout.collapsedGroupIds).toEqual([]);
});

test('positions survive JSON restoration and old v1 backups still open', () => {
  const project = createProject();
  const moved = placeAnalysisCanvasWord(project, { tokenId: wordIds(project)[0], column: 8, row: 1 });
  expect(restoreAnalysisProject(JSON.parse(JSON.stringify(moved)))).toEqual(moved);
  expect(restoreAnalysisProject(project)).toEqual(project);
  expect(resetAnalysisCanvas(moved).layout.words).toEqual({});
});

test('the canvas can grow repeatedly without moving saved words', () => {
  const project = placeAnalysisCanvasWord(createProject(), { tokenId: wordIds(createProject())[0], column: 8, row: 1 });
  const once = widenAnalysisCanvas(project);
  const twice = widenAnalysisCanvas(once, 24);
  expect(once.layout.columns).toBe(project.layout.columns + 12);
  expect(twice.layout.columns).toBe(project.layout.columns + 36);
  expect(twice.layout.words).toEqual(project.layout.words);
  expect(restoreAnalysisProject(JSON.parse(JSON.stringify(twice)))).toEqual(twice);
});

test('invalid or foreign saved coordinates cannot enter the analysis', () => {
  const project = createProject();
  const id = wordIds(project)[0];
  for (const point of [{ column: -1, row: 0 }, { column: 0.5, row: 0 }, { column: 0, row: 256 }]) {
    expect(() => placeAnalysisCanvasWord(project, { tokenId: id, ...point })).toThrow();
    expect(() => restoreAnalysisProject({ ...project, layout: { columns: 36, words: { [id]: point } } })).toThrow();
  }
  expect(() => placeAnalysisCanvasWord(project, { tokenId: 'foreign', column: 0, row: 0 })).toThrow(/passage/);
  expect(() => restoreAnalysisProject({ ...project, layout: { columns: 36, words: { foreign: { column: 0, row: 0 } } } })).toThrow();
});

test('Hebrew defaults flow right-to-left while source identities and order stay canonical', () => {
  const project = createProject('hbo');
  const canvas = computeAnalysisCanvas(project);
  const [first, second] = canvas.blocks[0].words;
  expect(first.column).toBeGreaterThan(second.column);
  expect(canvas.blocks[0].words.map(word => word.id)).toEqual(wordIds(project));
  expectNoOverlaps(canvas);
});

test('measured long words fit the grid and retain deterministic collision resolution', () => {
  const project = createProject();
  const id = wordIds(project)[0];
  const options = { tokenWidths: { [id]: 5000 } };
  const moved = placeAnalysisCanvasWord(project, { tokenId: id, column: 30, row: 2 }, options);
  expect(computeAnalysisCanvas(moved, options).blocks[0].words[0].column).toBe(0);
  expectNoOverlaps(computeAnalysisCanvas(moved, options));
  expect(computeAnalysisCanvas(moved, options)).toEqual(computeAnalysisCanvas(moved, options));
});

test('empty propositions render as drop targets and selected words move as one block', () => {
  let project = createProject();
  project = addAnalysisProposition(project, { id: 'empty', tokenIds: [] });
  expect(computeAnalysisCanvas(project).blocks.find(item => item.id === 'empty')).toMatchObject({ kind: 'proposition', words: [] });
  const ids = wordIds(project).slice(0, 3);
  project = addAnalysisProposition(project, { id: 'filled', tokenIds: ids });
  const before = computeAnalysisCanvas(project).blocks.find(item => item.id === 'filled').words;
  const moved = moveAnalysisCanvasWords(project, { tokenIds: ids, columnDelta: 4, rowDelta: 2 });
  const after = computeAnalysisCanvas(moved).blocks.find(item => item.id === 'filled').words;
  expect(after.map((word, index) => [word.column - before[index].column, word.row - before[index].row]))
    .toEqual([[4, 2], [4, 2], [4, 2]]);
});
