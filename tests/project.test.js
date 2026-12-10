import { createAnalysisProject, adaptAnalysisPassage, addAnalysisProposition, addAnalysisGroup, updateAnalysisGroup,
  addAnalysisRelation, removeAnalysisProposition, restoreAnalysisProject, buildAnalysisOutline,
  addAnalysisConstituent, updateAnalysisConstituent, removeAnalysisConstituent,
  addAnalysisDependency, updateAnalysisDependency, removeAnalysisDependency,
  attachAnalysisConstituent, addAnalysisPropositionAnchor, updateAnalysisPropositionAnchor, applyAnalysisSemanticDrop,
  addAnalysisRelationAnchor, removeAnalysisRelationAnchor,
  addAnalysisGroupAnchor, removeAnalysisGroupAnchor, removeAnalysisGroup,
  traceAnalysisArgument,
  addAnalysisTokenToProposition, reassignAnalysisToken, removeAnalysisPropositionAnchor, detachAnalysisConstituent,
  removeAnalysisTokensFromProposition, addAnalysisNote, updateAnalysisNote, removeAnalysisNote,
  updateAnalysisRelation, removeAnalysisRelation, addParticipialFunctionAnalysis,
  addRecoveredAnalysisElement, removeRecoveredAnalysisElement, applyRecoveredElementDrop, attachTokenToRecoveredGovernor,
  updateParticipialFunctionAnalysis, removeParticipialFunctionAnalysis, addSyntacticConstructionLink,
  updateSyntacticConstructionLink, removeSyntacticConstructionLink } from '../docs/js/core/project.js';
import { createPracticePassage } from '../docs/js/core/practice-passages.js';
import { segmentLinguisticWords } from '../docs/js/vendor/linguistic-adapters/index.js';

function fixture() {
  const text = 'one two three four five six seven eight';
  const passage = { source: { sourceId: 'fixture', version: '1', language: 'en' }, unitKey: '1', text,
    records: segmentLinguisticWords(text, new Intl.Segmenter('en', { granularity: 'word' })) };
  return createAnalysisProject({ id: 'project', name: 'Test', passage });
}

function withPropositions() {
  let project = fixture();
  const unit = adaptAnalysisPassage(project.passage);
  for (let index = 0; index < 4; index += 1) project = addAnalysisProposition(project,
    { id: `p${index}`, tokenIds: unit.tokens.slice(index * 2, index * 2 + 2).map(token => token.id) });
  return project;
}

test('commands detach source data and do not mutate the project', () => {
  const project = fixture();
  const original = structuredClone(project);
  const unit = adaptAnalysisPassage(project.passage);
  const next = addAnalysisProposition(project, { id: 'p1', tokenIds: unit.tokens.slice(0, 2).map(token => token.id) });
  expect(project).toEqual(original);
  expect(next.propositions).toHaveLength(1);
  expect(next.passage.text).toBe(original.passage.text);
});

test('assignment accepts ordered discontinuity but rejects unknown, repeated, reversed, and already assigned tokens', () => {
  const project = fixture();
  const ids = adaptAnalysisPassage(project.passage).tokens.map(token => token.id);
  for (const tokenIds of [['missing'], [ids[0], ids[0]], [ids[1], ids[0]]]) {
    expect(() => addAnalysisProposition(project, { id: 'p', tokenIds })).toThrow();
  }
  expect(addAnalysisProposition(project, { id: 'discontinuous', tokenIds: [ids[0], ids[2]] }).propositions[0].tokenIds)
    .toEqual([ids[0], ids[2]]);
  const assigned = addAnalysisProposition(project, { id: 'p', tokenIds: [ids[0]] });
  expect(() => addAnalysisProposition(assigned, { id: 'q', tokenIds: [ids[0]] })).toThrow(/already/);
});

test('an empty proposition can receive its first source word later', () => {
  const project = fixture();
  const token = adaptAnalysisPassage(project.passage).tokens[0];
  const empty = addAnalysisProposition(project, { id: 'empty', tokenIds: [] });
  expect(empty.propositions[0].tokenIds).toEqual([]);
  expect(addAnalysisTokenToProposition(empty, { propositionId: 'empty', tokenId: token.id }).propositions[0].tokenIds)
    .toEqual([token.id]);
});

test('propositions are restored in source order independently of creation order', () => {
  let project = fixture();
  const ids = adaptAnalysisPassage(project.passage).tokens.map(token => token.id);
  project = addAnalysisProposition(project, { id: 'last', tokenIds: [ids[7]] });
  project = addAnalysisProposition(project, { id: 'first', tokenIds: [ids[0]] });
  expect(project.propositions.map(item => item.id)).toEqual(['first', 'last']);
});

test('any unassigned source word can be added to a proposition without duplicating assignment', () => {
  let project = fixture();
  const ids = adaptAnalysisPassage(project.passage).tokens.map(token => token.id);
  project = addAnalysisProposition(project, { id: 'p', tokenIds: [ids[1], ids[2]] });
  project = addAnalysisTokenToProposition(project, { propositionId: 'p', tokenId: ids[0] });
  project = addAnalysisTokenToProposition(project, { propositionId: 'p', tokenId: ids[3] });
  expect(project.propositions[0].tokenIds).toEqual(ids.slice(0, 4));
  project = addAnalysisTokenToProposition(project, { propositionId: 'p', tokenId: ids[5] });
  expect(project.propositions[0].tokenIds).toEqual([...ids.slice(0, 4), ids[5]]);
  expect(() => addAnalysisTokenToProposition(project, { propositionId: 'p', tokenId: ids[2] })).toThrow(/already/);
});

test('reassigning a word between propositions clears its former semantic hooks', () => {
  let project = withPropositions();
  const tokenId = project.propositions[0].tokenIds[0];
  project = addAnalysisConstituent(project, { id: 'moved-unit', tokenIds: [tokenId], label: 'moved' });
  project = attachAnalysisConstituent(project, { propositionId: 'p0', constituentId: 'moved-unit', role: 'subject', realization: 'explicit' });
  project = addAnalysisPropositionAnchor(project, { propositionId: 'p0', tokenId, function: 'continuation' });
  project = reassignAnalysisToken(project, { tokenId, fromPropositionId: 'p0', toPropositionId: 'p1' });
  expect(project.propositions.find(item => item.id === 'p0')).toMatchObject({ constituentRoles: [], anchors: [] });
  expect(project.propositions.find(item => item.id === 'p0').tokenIds).not.toContain(tokenId);
  expect(project.propositions.find(item => item.id === 'p1').tokenIds).toContain(tokenId);
  expect(project.propositions.find(item => item.id === 'p1').constituentRoles ?? []).toEqual([]);
});

test('any unanchored words can return to source, including emptying a proposition', () => {
  let project = fixture();
  const ids = adaptAnalysisPassage(project.passage).tokens.map(token => token.id);
  project = addAnalysisProposition(project, { id: 'p', tokenIds: ids.slice(1, 5) });
  project = removeAnalysisTokensFromProposition(project, { propositionId: 'p', tokenIds: [ids[1], ids[2]] });
  expect(project.propositions[0].tokenIds).toEqual(ids.slice(3, 5));
  expect(() => removeAnalysisTokensFromProposition(project, { propositionId: 'p', tokenIds: [ids[3]] })).not.toThrow();
  expect(removeAnalysisTokensFromProposition(project, { propositionId: 'p', tokenIds: ids.slice(3, 5) }).propositions[0].tokenIds).toEqual([]);
});

test('returning a middle word is allowed but an explicitly role-anchored word is rejected', () => {
  let project = fixture();
  const ids = adaptAnalysisPassage(project.passage).tokens.map(token => token.id);
  project = addAnalysisProposition(project, { id: 'p', tokenIds: ids.slice(0, 4) });
  project = removeAnalysisTokensFromProposition(project, { propositionId: 'p', tokenIds: [ids[1]] });
  expect(project.propositions[0].tokenIds).toEqual([ids[0], ids[2], ids[3]]);
  project = addAnalysisConstituent(project, { id: 'verb', tokenIds: [ids[0]] });
  project = attachAnalysisConstituent(project, { propositionId: 'p', constituentId: 'verb', role: 'predicate', realization: 'explicit' });
  expect(() => removeAnalysisTokensFromProposition(project, { propositionId: 'p', tokenIds: [ids[0]] })).toThrow(/grammatical role/);
});

test('laminar groups derive one ordered primary tree', () => {
  let project = withPropositions();
  project = addAnalysisGroup(project, { id: 'inner', propositionIds: ['p1', 'p2'], label: 'Support' });
  project = addAnalysisGroup(project, { id: 'outer', propositionIds: ['p0', 'p1', 'p2', 'p3'] });
  project = updateAnalysisGroup(project, { id: 'inner', label: 'Supporting claim' });
  const tree = buildAnalysisOutline(project);
  expect(tree.map(item => item.id)).toEqual(['outer']);
  expect(tree[0].children.map(item => item.id)).toEqual(['p0', 'inner', 'p3']);
  expect(tree[0].children[1].children.map(item => item.id)).toEqual(['p1', 'p2']);
  expect(tree[0].children[1].label).toBe('Supporting claim');
});

test('crossing, nonconsecutive, duplicate, reversed, and singleton groups are rejected', () => {
  const project = addAnalysisGroup(withPropositions(), { id: 'g', propositionIds: ['p0', 'p1', 'p2'] });
  for (const propositionIds of [['p1', 'p2', 'p3'], ['p0', 'p2'], ['p0', 'p1', 'p2'], ['p1', 'p0'], ['p0']]) {
    expect(() => addAnalysisGroup(project, { id: 'bad', propositionIds })).toThrow();
  }
});

test('semantic edges do not alter primary placement; dangling edges/groups are removed', () => {
  let project = addAnalysisGroup(withPropositions(), { id: 'g', propositionIds: ['p0', 'p1'] });
  const before = buildAnalysisOutline(project);
  project = addAnalysisRelation(project, { id: 'r', from: 'p2', to: 'p0', label: 'supports' });
  expect(buildAnalysisOutline(project)).toEqual(before);
  expect(() => addAnalysisRelation(project, { id: 'bad', from: 'p0', to: 'missing', label: 'supports' })).toThrow();
  expect(() => addAnalysisRelation(project, { id: 'bad', from: 'p0', to: 'p0', label: 'supports' })).toThrow();
  const removed = removeAnalysisProposition(project, 'p0');
  expect(removed.groups).toEqual([]);
  expect(removed.relations).toEqual([]);
  expect(removed.propositions).toHaveLength(3);
});

test('coordination and subordination remain grammatical assertions independent of discourse relations', () => {
  let project = withPropositions();
  project = addSyntacticConstructionLink(project, { id: 'syntax', from: 'p1', to: 'p0', type: 'subordination' });
  project = addAnalysisRelation(project, { id: 'discourse', from: 'p1', to: 'p0', type: 'reason' });
  expect(project.syntacticLinks).toEqual([{ id: 'syntax', from: 'p1', to: 'p0', type: 'subordination' }]);
  expect(project.relations[0]).toMatchObject({ id: 'discourse', type: 'reason' });
  project = updateSyntacticConstructionLink(project, { id: 'syntax', from: 'p0', to: 'p1', type: 'coordination' });
  expect(project.syntacticLinks[0]).toEqual({ id: 'syntax', from: 'p0', to: 'p1', type: 'coordination' });
  expect(project.relations[0]).toMatchObject({ id: 'discourse', from: 'p1', to: 'p0', type: 'reason' });
  expect(restoreAnalysisProject(JSON.parse(JSON.stringify(project)))).toEqual(project);
  project = removeSyntacticConstructionLink(project, 'syntax');
  expect(project.syntacticLinks).toEqual([]);
  expect(project.relations).toHaveLength(1);
});

test('syntactic construction links validate endpoints and clean up with removed propositions', () => {
  let project = withPropositions();
  expect(() => addSyntacticConstructionLink(project, { id: 'bad', from: 'p0', to: 'missing', type: 'coordination' })).toThrow(/different proposition/);
  expect(() => addSyntacticConstructionLink(project, { id: 'bad', from: 'p0', to: 'p1', type: 'cause' })).toThrow(/coordination or subordination/);
  project = addSyntacticConstructionLink(project, { id: 'syntax', from: 'p0', to: 'p1', type: 'coordination' });
  expect(removeAnalysisProposition(project, 'p0').syntacticLinks).toEqual([]);
});

test('argument tracing finds the connected semantic component in stable order', () => {
  let project = withPropositions();
  project = addAnalysisRelation(project, { id: 'r1', from: 'p0', to: 'p1', type: 'evidence' });
  project = addAnalysisRelation(project, { id: 'r2', from: 'p2', to: 'p1', type: 'reason' });
  expect(traceAnalysisArgument(project, 'r2')).toEqual({ propositionIds: ['p0', 'p1', 'p2'], relationIds: ['r1', 'r2'] });
  expect(() => traceAnalysisArgument(project, 'missing')).toThrow(/known/);
});

test('competing participial functions remain unresolved until one is deliberately accepted', () => {
  let project = fixture();
  const ids = adaptAnalysisPassage(project.passage).tokens.map(item => item.id);
  project = addAnalysisProposition(project, { id: 'p', tokenIds: ids.slice(0, 4) });
  project = addAnalysisConstituent(project, { id: 'participle', tokenIds: [ids[1]], label: 'speaking' });
  project = attachAnalysisConstituent(project, { propositionId: 'p', constituentId: 'participle', role: 'modifier', realization: 'explicit' });
  project = addParticipialFunctionAnalysis(project, { id: 'pa', propositionId: 'p', constituentId: 'participle',
    candidateFunctionIds: ['adverbial-temporal', 'adverbial-causal'], status: 'unresolved', note: 'Context permits either.' });
  expect(project.participialAnalyses[0]).toMatchObject({ candidateFunctionIds: ['adverbial-temporal', 'adverbial-causal'], status: 'unresolved' });
  expect(() => updateParticipialFunctionAnalysis(project, { ...project.participialAnalyses[0], status: 'accepted' })).toThrow(/exactly one/);
  project = updateParticipialFunctionAnalysis(project, { ...project.participialAnalyses[0], candidateFunctionIds: ['adverbial-causal'], status: 'accepted' });
  expect(project.participialAnalyses[0]).toMatchObject({ candidateFunctionIds: ['adverbial-causal'], status: 'accepted' });
  expect(restoreAnalysisProject(JSON.parse(JSON.stringify(project)))).toEqual(project);
  expect(() => detachAnalysisConstituent(project, { propositionId: 'p', constituentId: 'participle', role: 'modifier' })).toThrow(/participial/);
  project = removeParticipialFunctionAnalysis(project, 'pa');
  expect(project.participialAnalyses).toEqual([]);
});

test('participial analyses require assigned constituents and supported unique candidates', () => {
  let project = fixture();
  const ids = adaptAnalysisPassage(project.passage).tokens.map(item => item.id);
  project = addAnalysisProposition(project, { id: 'p', tokenIds: ids.slice(0, 2) });
  project = addAnalysisConstituent(project, { id: 'participle', tokenIds: [ids[0]] });
  const input = { id: 'pa', propositionId: 'p', constituentId: 'participle', status: 'unresolved' };
  expect(() => addParticipialFunctionAnalysis(project, { ...input, candidateFunctionIds: ['adverbial-causal'] })).toThrow(/Assign/);
  project = attachAnalysisConstituent(project, { propositionId: 'p', constituentId: 'participle', role: 'modifier', realization: 'explicit' });
  for (const candidateFunctionIds of [[], ['unknown'], ['substantival', 'substantival']]) {
    expect(() => addParticipialFunctionAnalysis(project, { ...input, candidateFunctionIds })).toThrow(/supported/);
  }
});

test('controlled discourse relationships retain a stable type and canonical label', () => {
  const project = addAnalysisRelation(withPropositions(), { id: 'r', from: 'p1', to: 'p0', type: 'purpose' });
  expect(project.relations[0]).toEqual({ id: 'r', from: 'p1', to: 'p0', type: 'purpose', label: 'Purpose' });
  const revised = updateAnalysisRelation(project, { id: 'r', from: 'p0', to: 'p1', type: 'evidence' });
  expect(revised.relations[0]).toEqual({ id: 'r', from: 'p0', to: 'p1', type: 'evidence', label: 'Evidence' });
  expect(project.relations[0].type).toBe('purpose');
  expect(() => addAnalysisRelation(withPropositions(), { id: 'r', from: 'p1', to: 'p0', type: 'unknown' })).toThrow(/supported/);
});

test('discourse groups can be relationship endpoints and carry independent connective cues', () => {
  let project = withPropositions();
  project = addAnalysisGroup(project, { id: 'premises', propositionIds: ['p0', 'p1'], label: 'Premises' });
  project = addAnalysisGroup(project, { id: 'conclusion', propositionIds: ['p2', 'p3'], label: 'Conclusion' });
  const tokenId = project.propositions[0].tokenIds[0];
  project = addAnalysisGroupAnchor(project, { groupId: 'premises', tokenId, function: 'coordination' });
  project = addAnalysisRelation(project, { id: 'r', from: 'premises', to: 'conclusion', type: 'evidence' });
  expect(project.relations[0]).toMatchObject({ from: 'premises', to: 'conclusion', type: 'evidence' });
  expect(traceAnalysisArgument(project, 'r').propositionIds).toEqual(['p0', 'p1', 'p2', 'p3']);
  expect(restoreAnalysisProject(JSON.parse(JSON.stringify(project)))).toEqual(project);
  project = removeAnalysisGroupAnchor(project, { groupId: 'premises', tokenId });
  expect(project.groups[0].anchors).toEqual([]);
  project = removeAnalysisGroup(project, 'premises');
  expect(project.relations).toEqual([]);
  expect(project.groups.map(item => item.id)).toEqual(['conclusion']);
});

test('word and proposition notes validate, round-trip, and clean up with their proposition', () => {
  let project = withPropositions();
  const tokenId = adaptAnalysisPassage(project.passage).tokens[0].id;
  project = addAnalysisNote(project, { id: 'word-note', targetType: 'token', targetId: tokenId, text: '  lexical observation  ' });
  project = addAnalysisNote(project, { id: 'prop-note', targetType: 'proposition', targetId: 'p0', text: 'Main assertion' });
  expect(project.notes.map(item => item.text)).toEqual(['lexical observation', 'Main assertion']);
  project = updateAnalysisNote(project, { id: 'prop-note', text: ' Revised assertion ' });
  expect(project.notes[1]).toEqual({ id: 'prop-note', targetType: 'proposition', targetId: 'p0', text: 'Revised assertion' });
  expect(restoreAnalysisProject(JSON.parse(JSON.stringify(project)))).toEqual(project);
  const removedNote = removeAnalysisNote(project, 'word-note');
  expect(removedNote.notes.map(item => item.id)).toEqual(['prop-note']);
  expect(removeAnalysisProposition(project, 'p0').notes.map(item => item.id)).toEqual(['word-note']);
});

test('relationship notes round-trip and are removed atomically with their edge', () => {
  let project = addAnalysisRelation(withPropositions(), { id: 'r', from: 'p1', to: 'p0', type: 'reason' });
  project = addAnalysisNote(project, { id: 'relation-note', targetType: 'relation', targetId: 'r', text: 'Key inferential step' });
  expect(restoreAnalysisProject(JSON.parse(JSON.stringify(project)))).toEqual(project);
  expect(removeAnalysisRelation(project, 'r').notes).toEqual([]);
  expect(removeAnalysisProposition(project, 'p1').notes).toEqual([]);
});

test('notes accept controlled categories and reject unknown categories', () => {
  let project = withPropositions();
  project = addAnalysisNote(project, { id: 'categorized', targetType: 'proposition', targetId: 'p0',
    text: 'Clause-level observation', category: 'grammatical' });
  expect(project.notes[0].category).toBe('grammatical');
  project = updateAnalysisNote(project, { id: 'categorized', text: 'Discourse observation', category: 'discourse' });
  expect(project.notes[0].category).toBe('discourse');
  expect(() => addAnalysisNote(project, { id: 'bad', targetType: 'proposition', targetId: 'p0', text: 'x', category: 'unknown' })).toThrow(/category/);
});

test('entity IDs cannot collide across node/edge collections', () => {
  const project = withPropositions();
  expect(() => addAnalysisGroup(project, { id: 'p0', propositionIds: ['p0', 'p1'] })).toThrow(/unique/);
  expect(() => addAnalysisRelation(project, { id: 'p0', from: 'p0', to: 'p1', label: 'x' })).toThrow(/unique/);
});

test('one source constituent can fill explicit and implicit proposition roles without duplicating coverage', () => {
  let project = withPropositions();
  const subjectToken = project.propositions[0].tokenIds[0];
  project = addAnalysisConstituent(project, { id: 'people', tokenIds: [subjectToken], label: 'the people' });
  project = attachAnalysisConstituent(project,
    { propositionId: 'p0', constituentId: 'people', role: 'subject', realization: 'explicit' });
  project = attachAnalysisConstituent(project,
    { propositionId: 'p1', constituentId: 'people', role: 'subject', realization: 'implicit' });
  expect(project.constituents).toEqual([{ id: 'people', tokenIds: [subjectToken], label: 'the people' }]);
  expect(project.propositions[1].constituentRoles).toEqual([
    { constituentId: 'people', role: 'subject', realization: 'implicit' },
  ]);
  expect(project.propositions.flatMap(item => item.tokenIds)).toHaveLength(8);
  expect(() => attachAnalysisConstituent(project,
    { propositionId: 'p1', constituentId: 'people', role: 'object', realization: 'explicit' })).toThrow(/inside/);
  project = detachAnalysisConstituent(project, { propositionId: 'p1', constituentId: 'people', role: 'subject' });
  expect(project.propositions[1].constituentRoles).toEqual([]);
  expect(project.constituents).toHaveLength(1);
  project = updateAnalysisConstituent(project, { id: 'people', label: 'the gathered people' });
  expect(project.constituents[0].label).toBe('the gathered people');
  project = addAnalysisNote(project, { id: 'constituent-note', targetType: 'constituent', targetId: 'people', text: 'Plural understood subject' });
  expect(() => removeAnalysisConstituent(project, 'people')).toThrow(/every proposition role/);
  project = detachAnalysisConstituent(project, { propositionId: 'p0', constituentId: 'people', role: 'subject' });
  project = removeAnalysisConstituent(project, 'people');
  expect(project.constituents).toEqual([]);
  expect(project.notes).toEqual([]);
});

test('modifier dependencies target constituents and retain editable adjective function', () => {
  let project = withPropositions();
  const [modifierToken, targetToken] = project.propositions[0].tokenIds;
  project = addAnalysisConstituent(project, { id: 'modifier', tokenIds: [modifierToken], label: 'good' });
  project = addAnalysisConstituent(project, { id: 'head', tokenIds: [targetToken], label: 'work' });
  project = attachAnalysisConstituent(project, { propositionId: 'p0', constituentId: 'modifier', role: 'modifier', realization: 'explicit' });
  project = attachAnalysisConstituent(project, { propositionId: 'p0', constituentId: 'head', role: 'direct object', realization: 'explicit' });
  project = addAnalysisDependency(project, { id: 'dependency', propositionId: 'p0', modifierId: 'modifier', targetId: 'head', function: 'attributive' });
  expect(project.dependencies[0]).toMatchObject({ modifierId: 'modifier', targetId: 'head', function: 'attributive' });
  expect(() => detachAnalysisConstituent(project, { propositionId: 'p0', constituentId: 'head', role: 'direct object' })).toThrow(/dependency/);
  project = updateAnalysisDependency(project, { id: 'dependency', propositionId: 'p0', modifierId: 'modifier', targetId: 'head', function: 'predicative' });
  expect(project.dependencies[0].function).toBe('predicative');
  expect(restoreAnalysisProject(JSON.parse(JSON.stringify(project)))).toEqual(project);
  project = removeAnalysisDependency(project, 'dependency');
  expect(project.dependencies).toEqual([]);
});

test('connective anchors overlap source coverage without becoming duplicate proposition tokens', () => {
  let project = withPropositions();
  const connective = project.propositions[1].tokenIds[0];
  project = addAnalysisPropositionAnchor(project,
    { propositionId: 'p1', tokenId: connective, function: 'purpose' });
  expect(project.propositions[1].anchors).toEqual([
    { tokenId: connective, kind: 'connective', function: 'purpose' },
  ]);
  expect(project.propositions[1].tokenIds).toHaveLength(2);
  expect(() => addAnalysisPropositionAnchor(project,
    { propositionId: 'p1', tokenId: connective })).toThrow(/already anchors/);
  project = removeAnalysisPropositionAnchor(project, { propositionId: 'p1', tokenId: connective });
  expect(project.propositions[1].anchors).toEqual([]);
});

test('labeled semantic drops create anchors, grammatical functions, and acyclic dependencies', () => {
  let project = withPropositions();
  const [cue, subject, predicate, object] = project.propositions.flatMap(item => item.tokenIds);
  project = applyAnalysisSemanticDrop(project, { propositionId: 'p0', tokenId: cue, target: { kind: 'anchor' } });
  project = updateAnalysisPropositionAnchor(project, { propositionId: 'p0', tokenId: cue, function: 'contrast' });
  expect(project.propositions[0].anchors).toEqual([{ tokenId: cue, kind: 'connective', function: 'contrast' }]);
  project = applyAnalysisSemanticDrop(project, { propositionId: 'p0', tokenId: subject, target: { kind: 'role', role: 'subject' },
    constituentId: 'subject-unit' });
  expect(project.propositions[0].constituentRoles).toContainEqual({ constituentId: 'subject-unit', role: 'subject', realization: 'explicit' });

  project = applyAnalysisSemanticDrop(project, { propositionId: 'p1', tokenId: object,
    target: { kind: 'dependency', governorTokenId: predicate, mode: 'inline' }, constituentId: 'object-unit',
    governorConstituentId: 'predicate-unit', dependencyId: 'dependency', phraseConstituentId: 'predicate-phrase' });
  expect(project.dependencies).toContainEqual({ id: 'dependency', propositionId: 'p1', modifierId: 'object-unit',
    targetId: 'predicate-unit', function: 'general', provenance: { kind: 'canvas-drop' } });
  expect(project.propositions[1].constituentRoles).toBeUndefined();
  expect(project.constituents.some(item => item.id === 'predicate-phrase')).toBe(false);
  project = applyAnalysisSemanticDrop(project, { propositionId: 'p1', tokenId: predicate,
    target: { kind: 'role', role: 'object' }, constituentId: 'unused-role-unit' });
  expect(project.propositions[1].constituentRoles).toContainEqual({ constituentId: 'predicate-unit',
    role: 'object', realization: 'explicit' });
  expect(() => applyAnalysisSemanticDrop(project, { propositionId: 'p1', tokenId: predicate,
    target: { kind: 'dependency', governorTokenId: object }, constituentId: 'unused',
    governorConstituentId: 'unused-2', dependencyId: 'cycle', phraseConstituentId: 'cycle-phrase' })).toThrow(/governor|cycle/);
  expect(restoreAnalysisProject(JSON.parse(JSON.stringify(project)))).toEqual(project);
});

test('a source cue can anchor a relationship without changing its semantic type or token coverage', () => {
  let project = addAnalysisRelation(withPropositions(), { id: 'r', from: 'p1', to: 'p0', type: 'reason' });
  const tokenId = project.propositions[1].tokenIds[0];
  const coverage = project.propositions.flatMap(item => item.tokenIds);
  project = addAnalysisRelationAnchor(project, { relationId: 'r', tokenId, function: 'cause' });
  expect(project.relations[0]).toMatchObject({ type: 'reason', anchors: [{ tokenId, kind: 'connective', function: 'cause' }] });
  expect(project.propositions.flatMap(item => item.tokenIds)).toEqual(coverage);
  project = updateAnalysisRelation(project, { id: 'r', from: 'p1', to: 'p0', type: 'evidence' });
  expect(project.relations[0].anchors).toHaveLength(1);
  expect(restoreAnalysisProject(JSON.parse(JSON.stringify(project)))).toEqual(project);
  project = removeAnalysisRelationAnchor(project, { relationId: 'r', tokenId });
  expect(project.relations[0].anchors).toEqual([]);
});

test('reusable roles and connective anchors round-trip with older v1 projects remaining valid', () => {
  let project = withPropositions();
  const tokenId = project.propositions[0].tokenIds[0];
  project = addAnalysisConstituent(project, { id: 'shared', tokenIds: [tokenId] });
  project = attachAnalysisConstituent(project,
    { propositionId: 'p1', constituentId: 'shared', role: 'predicate', realization: 'implicit' });
  project = addAnalysisPropositionAnchor(project,
    { propositionId: 'p1', tokenId: project.propositions[1].tokenIds[0], function: 'result' });
  expect(restoreAnalysisProject(JSON.parse(JSON.stringify(project)))).toEqual(project);
  const legacy = structuredClone(withPropositions());
  delete legacy.constituents;
  expect(restoreAnalysisProject(legacy).constituents).toEqual([]);
});

test('inserting inside a group cannot silently change membership', () => {
  let project = fixture();
  const ids = adaptAnalysisPassage(project.passage).tokens.map(token => token.id);
  project = addAnalysisProposition(project, { id: 'left', tokenIds: [ids[0]] });
  project = addAnalysisProposition(project, { id: 'right', tokenIds: [ids[7]] });
  project = addAnalysisGroup(project, { id: 'g', propositionIds: ['left', 'right'] });
  expect(() => addAnalysisProposition(project, { id: 'middle', tokenIds: [ids[3]] })).toThrow(/consecutive|surrounding/);
});

test('JSON restoration validates source and semantic constraints without partial mutation', () => {
  const project = addAnalysisGroup(withPropositions(), { id: 'g', propositionIds: ['p0', 'p1'] });
  expect(restoreAnalysisProject(JSON.parse(JSON.stringify(project)))).toEqual(project);
  expect(() => restoreAnalysisProject({ ...project, schemaVersion: 9 })).toThrow(/format/);
  expect(() => restoreAnalysisProject({ ...project, propositions: [project.propositions[0], project.propositions[0]] })).toThrow();
  expect(() => restoreAnalysisProject({ ...project, groups: [{ id: 'g', propositionIds: ['missing', 'p0'] }] })).toThrow();
});

test.each(['en', 'grc', 'hbo'])('practice %s text preserves exact Unicode and versioned identities', language => {
  const passage = createPracticePassage(language);
  const unit = adaptAnalysisPassage(passage);
  expect(unit.tokens.length).toBeGreaterThan(3);
  expect(unit.source.language).toBe(language);
  for (const token of unit.tokens) expect(unit.text.slice(token.range.start, token.range.end)).toBe(token.text);
  const changed = adaptAnalysisPassage({ ...passage, source: { ...passage.source, version: '2' } });
  expect(changed.tokens[0].id).not.toBe(unit.tokens[0].id);
});

test('range validation rejects splitting a pointed Hebrew grapheme', () => {
  const passage = { source: { sourceId: 'h', version: '1', language: 'hbo' }, unitKey: '1', text: 'שָׁ', records: [{ text: 'ש', start: 0, end: 1 }] };
  expect(() => adaptAnalysisPassage(passage)).toThrow(/grapheme/);
});

test('supplied lexical annotations retain language, provenance, and raw scheme', () => {
  const passage = { source: { sourceId: 'g', version: '1', language: 'grc', provenance: { providerId: 'fixture' } }, unitKey: '1',
    glossLanguage: 'en', morphologyScheme: 'fixture-codes', records: [{ text: 'λόγος', lemma: 'λόγος', gloss: 'word', strongs: 'G3056', morph: 'N-NSM' }] };
  const unit = adaptAnalysisPassage(passage);
  expect(unit.text).toBeNull();
  expect(unit.annotations.find(item => item.kind === 'gloss')).toMatchObject({ value: 'word', language: 'en' });
  expect(unit.annotations.find(item => item.kind === 'morphology')).toMatchObject({ value: 'N-NSM', scheme: 'fixture-codes', provenance: { providerId: 'fixture' } });
});

test('supplied written and read alternatives preserve the canonical source token', () => {
  const passage = { source: { sourceId: 'h', version: '1', language: 'hbo', provenance: { providerId: 'reading-fixture' } }, unitKey: '1',
    records: [{ id: 'w1', text: 'הוא', readingAlternative: { written: 'הוא', read: 'היא', type: 'qere-ketiv' } }] };
  const unit = adaptAnalysisPassage(passage);
  expect(unit.tokens[0].text).toBe('הוא');
  expect(unit.annotations.find(item => item.kind === 'readingAlternative')).toMatchObject({
    value: { written: 'הוא', read: 'היא', type: 'qere-ketiv' }, scheme: 'provider-reading-alternative',
    status: 'provided', provenance: { providerId: 'reading-fixture' },
  });
  expect(() => adaptAnalysisPassage({ ...passage, records: [{ text: 'הוא', readingAlternative: { written: 'היא', read: 'הוא' } }] }))
    .toThrow(/written form must equal/);
});

test('a supplied implicit syntactic unit has provenance without fabricated source tokens', () => {
  let project = withPropositions();
  project = addAnalysisConstituent(project, { id: 'understood-subject', tokenIds: [], label: 'Paul',
    grammaticalCategory: 'nominal', provenance: { kind: 'user-supplied' } });
  project = attachAnalysisConstituent(project, { propositionId: 'p1', constituentId: 'understood-subject',
    role: 'subject', realization: 'implicit' });
  const restored = restoreAnalysisProject(JSON.parse(JSON.stringify(project)));
  expect(restored.constituents.find(item => item.id === 'understood-subject')).toMatchObject({
    tokenIds: [], label: 'Paul', grammaticalCategory: 'nominal', provenance: { kind: 'user-supplied' },
  });
  expect(restored.propositions.find(item => item.id === 'p1').constituentRoles).toContainEqual({
    constituentId: 'understood-subject', role: 'subject', realization: 'implicit',
  });
  expect(() => attachAnalysisConstituent(restored, { propositionId: 'p2', constituentId: 'understood-subject',
    role: 'subject', realization: 'explicit' })).toThrow(/explicit role/);
  expect(() => addAnalysisConstituent(project, { id: 'unprovenanced', tokenIds: [], label: 'someone',
    grammaticalCategory: 'nominal' })).toThrow(/provenance/);
});

test('recovered occurrences reuse one source word while accepting roles and dependencies per proposition', () => {
  let project = withPropositions();
  const tokens = adaptAnalysisPassage(project.passage).tokens;
  project = addRecoveredAnalysisElement(project, { id: 'recovered-one', propositionId: 'p1', sourceTokenId: tokens[0].id });
  project = addRecoveredAnalysisElement(project, { id: 'recovered-two', propositionId: 'p2', sourceTokenId: tokens[0].id });
  expect(project.recoveredElements.map(item => item.sourceTokenId)).toEqual([tokens[0].id, tokens[0].id]);
  expect(project.constituents.filter(item => item.tokenIds.includes(tokens[0].id))).toHaveLength(1);
  project = applyRecoveredElementDrop(project, { propositionId: 'p1', movedId: 'recovered-one',
    target: { kind: 'role', role: 'subject' } });
  project = applyRecoveredElementDrop(project, { propositionId: 'p1', movedId: 'recovered-one',
    target: { kind: 'dependency', governorTokenId: tokens[3].id, function: 'adverbial' },
    governorConstituentId: 'governor', dependencyId: 'recovered-to-governor' });
  project = attachTokenToRecoveredGovernor(project, { propositionId: 'p1', tokenId: tokens[2].id,
    recoveredId: 'recovered-one', constituentId: 'dependent', dependencyId: 'dependency' });
  expect(project.propositions.find(item => item.id === 'p1').constituentRoles[0]).toMatchObject({
    role: 'subject', realization: 'implicit',
  });
  expect(project.dependencies[0]).toMatchObject({ modifierId: project.recoveredElements[0].constituentId,
    targetId: 'governor', function: 'adverbial' });
  expect(project.dependencies[1]).toMatchObject({ modifierId: 'dependent',
    targetId: project.recoveredElements[0].constituentId });
  expect(restoreAnalysisProject(JSON.parse(JSON.stringify(project))).recoveredElements).toEqual(project.recoveredElements);
  expect(() => removeRecoveredAnalysisElement(project, 'recovered-one')).toThrow(/dependencies/);
});
