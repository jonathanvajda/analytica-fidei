import { adaptProfiledPassage } from './linguistic-profiles.js';
import { normalizeAnalysisPresentation } from './presentation.js';
import { adaptParsedAnalysisDataset, restoreParsedAnalysisProposals } from './parsed-analysis-proposals.js';

/** @file Pure analysis commands. IDs are supplied by the caller; no clock, DOM or storage. */
/** @typedef {{id:string, tokenIds:string[], constituentRoles?:AnalysisConstituentRole[], anchors?:AnalysisAnchor[]}} AnalysisProposition */
/** @typedef {{id:string, tokenIds:string[], label:string}} AnalysisConstituent */
/** @typedef {{constituentId:string, role:string, realization:'explicit'|'implicit'}} AnalysisConstituentRole */
/** @typedef {{tokenId:string, kind:'connective', function:string}} AnalysisAnchor */
/** @typedef {{id:string,propositionId:string,modifierId:string,targetId?:string,function:'general'|'attributive'|'predicative'|'substantive'}} AnalysisDependency */
/** @typedef {{id:string,targetType:'token'|'proposition'|'relation'|'constituent',targetId:string,text:string}} AnalysisNote */
/** @typedef {{id:string, propositionIds:string[], label:string, anchors?:AnalysisAnchor[]}} AnalysisGroup */
/** @typedef {{id:string, from:string, to:string, label:string, type?:string, anchors?:AnalysisAnchor[]}} AnalysisRelation */
/** @typedef {{schemaVersion:number, id:string, name:string, passage:object, propositions:AnalysisProposition[], constituents:AnalysisConstituent[], dependencies:AnalysisDependency[], syntacticLinks:object[], participialAnalyses:object[], groups:AnalysisGroup[], relations:AnalysisRelation[], notes:AnalysisNote[], proposalReviews?:object[], layout?:{columns:number,words:object}}} AnalysisProject */
export function requireAnalysisCondition(condition, message) {
  if (!condition) throw new Error(message);
}

/** Small initial vocabulary from DA-Spec §13. IDs are stable data; labels are presentation. */
export const DISCOURSE_RELATION_TYPES = Object.freeze([
  { id: 'cause', label: 'Cause', sourceRole: 'cause', targetRole: 'effect', description: 'The source presents what brings about the target.' },
  { id: 'reason', label: 'Reason', sourceRole: 'reason', targetRole: 'supported claim', description: 'The source gives the reason for the target.' },
  { id: 'purpose', label: 'Purpose', sourceRole: 'intended purpose', targetRole: 'purposeful action', description: 'The source states the intended purpose of the target.' },
  { id: 'result', label: 'Result', sourceRole: 'result', targetRole: 'basis', description: 'The source states a result of the target.' },
  { id: 'condition', label: 'Condition', sourceRole: 'condition', targetRole: 'conditioned claim', description: 'The source states a condition for the target.' },
  { id: 'concession', label: 'Concession', sourceRole: 'concession', targetRole: 'qualified claim', description: 'The source concedes a point in relation to the target.' },
  { id: 'contrast', label: 'Contrast', sourceRole: 'contrasting item', targetRole: 'contrasted item', description: 'The source contrasts with the target.' },
  { id: 'explanation', label: 'Explanation', sourceRole: 'explanation', targetRole: 'explained claim', description: 'The source explains the target.' },
  { id: 'elaboration', label: 'Elaboration', sourceRole: 'elaboration', targetRole: 'developed claim', description: 'The source develops the target with further detail.' },
  { id: 'evidence', label: 'Evidence', sourceRole: 'evidence', targetRole: 'supported claim', description: 'The source supplies evidence for the target.' },
  { id: 'sequence', label: 'Sequence', sourceRole: 'following event', targetRole: 'preceding event', description: 'The source follows the target in discourse sequence.' },
  { id: 'summary', label: 'Summary', sourceRole: 'summary', targetRole: 'summarized material', description: 'The source summarizes the target.' },
]);

export const ANALYSIS_NOTE_CATEGORIES = Object.freeze([
  { id: 'general', label: 'General' }, { id: 'grammatical', label: 'Grammatical' },
  { id: 'lexical', label: 'Lexical' }, { id: 'discourse', label: 'Discourse' },
  { id: 'interpretive', label: 'Interpretive' },
]);

/** Normalize a parsed-record passage; no text reconstruction or guessed annotations.
 * @param {object} passage Shared token-record adapter input.
 * @returns {import('../vendor/linguistic-adapters/source-model.js').LinguisticUnit}
 */
export function adaptAnalysisPassage(passage) {
  return adaptProfiledPassage(passage);
}

/** Create a portable analysis document around one edition-specific passage.
 * @param {{id:string,name:string,passage:object}} input Explicit identity and parsed source.
 * @returns {AnalysisProject}
 */
export function createAnalysisProject({ id, name, passage }) {
  requireAnalysisCondition(typeof id === 'string' && id.trim(), 'A project ID is required.');
  requireAnalysisCondition(typeof name === 'string' && name.trim(), 'Give the project a name.');
  adaptAnalysisPassage(passage);
  return { schemaVersion: 1, id, name: name.trim(), passage: structuredClone(passage),
    propositions: [], constituents: [], recoveredElements: [], dependencies: [], syntacticLinks: [], participialAnalyses: [], groups: [], relations: [], notes: [], proposalReviews: [], analysisProposals: [] };
}

/** Restore through the same commands used for editing; reject invalid imports atomically.
 * @param {AnalysisProject} value Untrusted deserialized document.
 * @returns {AnalysisProject} Validated, detached document.
 */
export function restoreAnalysisProject(value) {
  requireAnalysisCondition(value?.schemaVersion === 1, 'Unsupported project format.');
  requireAnalysisCondition(['propositions', 'groups', 'relations'].every(key => Array.isArray(value[key])), 'Project collections are missing.');
  let project = createAnalysisProject(value);
  for (const constituent of value.constituents ?? []) project = addAnalysisConstituent(project, constituent);
  // Restore proposition coverage first so role references can target propositions
  // regardless of the order in which the backup was originally edited.
  for (const proposition of value.propositions) project = addAnalysisProposition(project,
    { id: proposition.id, tokenIds: proposition.tokenIds });
  for (const recovered of value.recoveredElements ?? []) project = addRecoveredAnalysisElement(project, recovered);
  for (const proposition of value.propositions) {
    for (const role of proposition.constituentRoles ?? []) project = attachAnalysisConstituent(project,
      { propositionId: proposition.id, ...role });
    for (const anchor of proposition.anchors ?? []) project = addAnalysisPropositionAnchor(project,
      { propositionId: proposition.id, ...anchor });
  }
  for (const dependency of value.dependencies ?? []) project = addAnalysisDependency(project, dependency);
  for (const link of value.syntacticLinks ?? []) project = addSyntacticConstructionLink(project, link);
  for (const analysis of value.participialAnalyses ?? []) project = addParticipialFunctionAnalysis(project, analysis);
  for (const group of value.groups) {
    project = addAnalysisGroup(project, group);
    for (const anchor of group.anchors ?? []) project = addAnalysisGroupAnchor(project, { groupId: group.id, ...anchor });
  }
  for (const relation of value.relations) {
    project = addAnalysisRelation(project, relation);
    for (const anchor of relation.anchors ?? []) project = addAnalysisRelationAnchor(project,
      { relationId: relation.id, ...anchor });
  }
  for (const note of value.notes ?? []) project = addAnalysisNote(project, note);
  for (const review of value.proposalReviews ?? []) project = rejectAnalysisProposal(project, review);
  project = { ...project, analysisProposals: restoreParsedAnalysisProposals(adaptAnalysisPassage(project.passage), value.analysisProposals ?? []) };
  requireAnalysisCondition(project.analysisProposals.filter(item => item.status === 'accepted')
    .every(item => item.type === 'clause'
      ? project.propositions.some(proposition => proposition.id === item.acceptedEntityId)
      : item.type === 'constituent' && project.constituents.some(constituent => constituent.id === item.acceptedEntityId)),
  'An accepted parsed proposal must reference its accepted analysis entity.');
  // Old v1 backups have no layout. Keep their semantic content and derive initial placement.
  if (value.layout === undefined) return project;
  const tokenIds = [...adaptAnalysisPassage(project.passage).tokens.map(token => token.id),
    ...(project.recoveredElements ?? []).map(item => item.id)];
  const layout = normalizeAnalysisPresentation(value.layout, tokenIds);
  requireAnalysisCondition(layout.collapsedGroupIds.every(id => project.groups.some(group => group.id === id)),
    'Collapsed presentation state must refer to known discourse groups.');
  requireAnalysisCondition(Object.keys(layout.dependencyModes).every(id => project.dependencies.some(item => item.id === id)),
    'Dependency presentation state must refer to known syntactic dependencies.');
  return { ...project, layout };
}

/** Import external parse assertions as reviewable drafts; accepted analysis is unchanged. */
export function importParsedAnalysisDataset(project, dataset) {
  const proposals = adaptParsedAnalysisDataset(adaptAnalysisPassage(project.passage), dataset,
    (project.analysisProposals ?? []).map(item => item.id));
  return { ...project, analysisProposals: [...(project.analysisProposals ?? []), ...proposals] };
}

function reviseParsedProposal(project, id, status, acceptedEntityId) {
  const proposal = (project.analysisProposals ?? []).find(item => item.id === id);
  requireAnalysisCondition(proposal, 'Choose a known parsed-analysis proposal.');
  requireAnalysisCondition(proposal.status !== status, `That proposal is already ${status}.`);
  return { ...project, analysisProposals: project.analysisProposals.map(item => item.id === id
    ? Object.freeze({ ...item, status, ...(acceptedEntityId ? { acceptedEntityId } : {}),
      ...(!acceptedEntityId && item.acceptedEntityId ? { acceptedEntityId: undefined } : {}) }) : item) };
}

/** Accept a clause boundary as a normal proposition through existing validation. */
export function acceptParsedClauseProposal(project, { proposalId, propositionId }) {
  const proposal = (project.analysisProposals ?? []).find(item => item.id === proposalId);
  requireAnalysisCondition(proposal?.type === 'clause' && proposal.status === 'proposed', 'Choose a proposed clause boundary.');
  const accepted = addAnalysisProposition(project, { id: propositionId, tokenIds: proposal.tokenIds });
  return reviseParsedProposal(accepted, proposalId, 'accepted', propositionId);
}

/** Accept a parsed phrase span as a reusable constituent without inventing a role. */
export function acceptParsedConstituentProposal(project, { proposalId, constituentId }) {
  const proposal = (project.analysisProposals ?? []).find(item => item.id === proposalId);
  requireAnalysisCondition(proposal?.type === 'constituent' && proposal.status === 'proposed', 'Choose a proposed constituent.');
  const label = typeof proposal.data.label === 'string' ? proposal.data.label : '';
  const accepted = addAnalysisConstituent(project, { id: constituentId, tokenIds: proposal.tokenIds, label });
  return reviseParsedProposal(accepted, proposalId, 'accepted', constituentId);
}

export function rejectParsedAnalysisProposal(project, id) {
  const proposal = (project.analysisProposals ?? []).find(item => item.id === id);
  requireAnalysisCondition(proposal?.status === 'proposed', 'Choose a proposed parsed-analysis assertion.');
  return reviseParsedProposal(project, id, 'rejected');
}

export function restoreParsedAnalysisProposal(project, id) {
  const proposal = (project.analysisProposals ?? []).find(item => item.id === id);
  requireAnalysisCondition(proposal?.status === 'rejected', 'Choose a rejected parsed-analysis assertion.');
  return reviseParsedProposal(project, id, 'proposed');
}

/** Persist rejection of a versioned automatic proposal without altering source or accepted analysis. */
export function rejectAnalysisProposal(project, { kind, tokenId, providerId, version }) {
  requireAnalysisCondition(kind === 'connective-cue', 'Choose a supported proposal kind.');
  requireAnalysisCondition(adaptAnalysisPassage(project.passage).tokens.some(item => item.id === tokenId), 'Choose a known proposal token.');
  requireAnalysisCondition(typeof providerId === 'string' && providerId.trim() && typeof version === 'string' && version.trim(),
    'Proposal review requires identified provenance.');
  const reviews = project.proposalReviews ?? [];
  requireAnalysisCondition(!reviews.some(item => item.kind === kind && item.tokenId === tokenId
    && item.providerId === providerId && item.version === version), 'That proposal is already rejected.');
  return { ...project, proposalReviews: [...reviews, { kind, tokenId, providerId, version, status: 'rejected' }] };
}

/** Remove a rejection so the current version of the proposal can be reviewed again. */
export function restoreAnalysisProposal(project, { kind, tokenId, providerId, version }) {
  const reviews = project.proposalReviews ?? [];
  const matches = item => item.kind === kind && item.tokenId === tokenId && item.providerId === providerId && item.version === version;
  requireAnalysisCondition(reviews.some(matches), 'Choose a rejected proposal to restore.');
  return { ...project, proposalReviews: reviews.filter(item => !matches(item)) };
}

/** Add an ordered, possibly discontinuous, unassigned token set without changing source order or text.
 * @param {AnalysisProject} project Current document.
 * @param {AnalysisProposition} input Explicit identity and source-order token IDs.
 * @returns {AnalysisProject}
 */
export function addAnalysisProposition(project, { id, tokenIds }) {
  const unit = adaptAnalysisPassage(project.passage);
  requireAnalysisCondition(Array.isArray(tokenIds), 'Provide an ordered token ID array.');
  const indices = tokenIds.map(tokenId => unit.tokens.findIndex(token => token.id === tokenId));
  requireAnalysisCondition(typeof id === 'string' && id.trim() && !analysisEntityIds(project).includes(id), 'Proposition ID must be unique.');
  requireAnalysisCondition(indices.every((index, position) => index >= 0 && (!position || index > indices[position - 1])),
    'Select distinct words in source order.');
  const assigned = new Set(project.propositions.flatMap(item => item.tokenIds));
  requireAnalysisCondition(tokenIds.every(tokenId => !assigned.has(tokenId)), 'Some selected words already belong to a proposition.');
  const propositions = [...project.propositions, { id, tokenIds: [...tokenIds] }]
    .sort((a, b) => {
      const ai = a.tokenIds.length ? unit.tokens.findIndex(token => token.id === a.tokenIds[0]) : Number.MAX_SAFE_INTEGER;
      const bi = b.tokenIds.length ? unit.tokens.findIndex(token => token.id === b.tokenIds[0]) : Number.MAX_SAFE_INTEGER;
      return ai - bi;
    });
  // Existing group endpoints must not silently absorb an inserted proposition.
  const next = { ...project, propositions };
  requireAnalysisCondition(project.groups.every(group => group.propositionIds.length === groupBounds(next, group).end - groupBounds(next, group).start + 1),
    'Remove the surrounding group before inserting a proposition inside it.');
  return next;
}

/** Add one previously unassigned source word to an existing proposition.
 * The resulting proposition must remain a consecutive source span; this keeps
 * coverage and proposition ordering deterministic while allowing missed edge
 * words to be recovered by drag and drop.
 * @param {AnalysisProject} project Current document.
 * @param {{propositionId:string,tokenId:string}} input Drop target and source word.
 * @returns {AnalysisProject}
 */
export function addAnalysisTokenToProposition(project, { propositionId, tokenId }) {
  const unit = adaptAnalysisPassage(project.passage);
  const proposition = project.propositions.find(item => item.id === propositionId);
  requireAnalysisCondition(proposition, 'Choose a known proposition.');
  const tokenIndex = unit.tokens.findIndex(token => token.id === tokenId);
  requireAnalysisCondition(tokenIndex >= 0, 'Choose a word from this source passage.');
  requireAnalysisCondition(!project.propositions.some(item => item.tokenIds.includes(tokenId)),
    'That word already belongs to a proposition.');
  const tokenIds = [...proposition.tokenIds, tokenId]
    .sort((a, b) => unit.tokens.findIndex(token => token.id === a) - unit.tokens.findIndex(token => token.id === b));
  const indices = tokenIds.map(id => unit.tokens.findIndex(token => token.id === id));
  const propositions = project.propositions.map(item => item.id === propositionId ? { ...item, tokenIds } : item)
    .sort((a, b) => {
      const ai = a.tokenIds.length ? unit.tokens.findIndex(token => token.id === a.tokenIds[0]) : Number.MAX_SAFE_INTEGER;
      const bi = b.tokenIds.length ? unit.tokens.findIndex(token => token.id === b.tokenIds[0]) : Number.MAX_SAFE_INTEGER;
      return ai - bi;
    });
  const next = { ...project, propositions };
  requireAnalysisCondition(project.groups.every(group => group.propositionIds.length === groupBounds(next, group).end - groupBounds(next, group).start + 1),
    'This drop would disrupt an existing proposition group.');
  return next;
}

/** Move one explicit source word between propositions as a fresh, unattached occurrence.
 * Semantic assertions involving that word in its former proposition are discarded;
 * proposition-level discourse relationships and annotations are retained.
 */
export function reassignAnalysisToken(project, { tokenId, fromPropositionId, toPropositionId }) {
  requireAnalysisCondition(fromPropositionId !== toPropositionId, 'Choose a different target proposition.');
  const unit = adaptAnalysisPassage(project.passage);
  const source = project.propositions.find(item => item.id === fromPropositionId);
  const target = project.propositions.find(item => item.id === toPropositionId);
  requireAnalysisCondition(source?.tokenIds.includes(tokenId), 'Choose a word in the source proposition.');
  requireAnalysisCondition(target, 'Choose a known target proposition.');
  requireAnalysisCondition(!project.propositions.some(item => item.id !== fromPropositionId && item.tokenIds.includes(tokenId)),
    'That word already belongs to another proposition.');
  const affectedUnits = new Set((project.constituents ?? []).filter(item => item.tokenIds.includes(tokenId)).map(item => item.id));
  const removedDependencyIds = new Set((project.dependencies ?? []).filter(item => item.propositionId === fromPropositionId
    && (affectedUnits.has(item.modifierId) || affectedUnits.has(item.targetId))).map(item => item.id));
  const tokenIds = [...target.tokenIds, tokenId]
    .sort((a, b) => unit.tokens.findIndex(token => token.id === a) - unit.tokens.findIndex(token => token.id === b));
  const dependencyModes = { ...(project.layout?.dependencyModes ?? {}) };
  for (const id of removedDependencyIds) delete dependencyModes[id];
  return { ...project,
    propositions: project.propositions.map(item => item.id === fromPropositionId
      ? { ...item, tokenIds: item.tokenIds.filter(id => id !== tokenId),
        constituentRoles: (item.constituentRoles ?? []).filter(role => !affectedUnits.has(role.constituentId)),
        anchors: (item.anchors ?? []).filter(anchor => anchor.tokenId !== tokenId) }
      : item.id === toPropositionId ? { ...item, tokenIds } : item),
    dependencies: (project.dependencies ?? []).filter(item => !removedDependencyIds.has(item.id)),
    participialAnalyses: (project.participialAnalyses ?? []).filter(item => item.propositionId !== fromPropositionId
      || !affectedUnits.has(item.constituentId)),
    ...(project.layout ? { layout: { ...project.layout, dependencyModes } } : {}) };
}

/** Return one or more edge words from a proposition to unassigned source staging. */
export function removeAnalysisTokensFromProposition(project, { propositionId, tokenIds }) {
  const proposition = project.propositions.find(item => item.id === propositionId);
  requireAnalysisCondition(proposition, 'Choose a known proposition.');
  requireAnalysisCondition(Array.isArray(tokenIds) && tokenIds.length > 0 && new Set(tokenIds).size === tokenIds.length,
    'Choose one or more distinct proposition words.');
  requireAnalysisCondition(tokenIds.every(id => proposition.tokenIds.includes(id)), 'Every returned word must belong to the proposition.');
  const remaining = proposition.tokenIds.filter(id => !tokenIds.includes(id));
  const explicitRoles = (proposition.constituentRoles ?? []).filter(item => item.realization === 'explicit');
  requireAnalysisCondition(explicitRoles.every(role => {
    const constituent = project.constituents.find(item => item.id === role.constituentId);
    return constituent.tokenIds.every(id => remaining.includes(id));
  }), 'Remove the affected explicit grammatical role before returning its source word.');
  return { ...project, propositions: project.propositions.map(item => item.id === propositionId
    ? { ...item, tokenIds: remaining } : item) };
}

function analysisEntityIds(project) {
  return [...project.propositions, ...(project.constituents ?? []), ...(project.dependencies ?? []), ...project.groups, ...project.relations,
    ...(project.recoveredElements ?? []), ...(project.syntacticLinks ?? []), ...(project.participialAnalyses ?? []), ...(project.notes ?? [])].map(item => item.id);
}

/** Add a user-authored note to one canonical analysis entity. */
export function addAnalysisNote(project, { id, targetType, targetId, text, category }) {
  requireAnalysisCondition(typeof id === 'string' && id.trim() && !analysisEntityIds(project).includes(id), 'Note ID must be unique.');
  requireAnalysisCondition(['token', 'proposition', 'relation', 'constituent'].includes(targetType), 'Choose a known analysis note target.');
  const known = targetType === 'token'
    ? adaptAnalysisPassage(project.passage).tokens.some(item => item.id === targetId)
    : targetType === 'proposition' ? project.propositions.some(item => item.id === targetId)
      : targetType === 'relation' ? project.relations.some(item => item.id === targetId)
        : project.constituents.some(item => item.id === targetId);
  requireAnalysisCondition(known, 'Choose a known note target.');
  requireAnalysisCondition(typeof text === 'string' && text.trim(), 'Write a note before saving.');
  requireAnalysisCondition(category === undefined || ANALYSIS_NOTE_CATEGORIES.some(item => item.id === category), 'Choose a supported note category.');
  return { ...project, notes: [...(project.notes ?? []), { id, targetType, targetId, text: text.trim(), ...(category ? { category } : {}) }] };
}

export function removeAnalysisNote(project, id) {
  requireAnalysisCondition((project.notes ?? []).some(item => item.id === id), 'Choose a known note.');
  return { ...project, notes: project.notes.filter(item => item.id !== id) };
}

/** Revise note text without changing its identity or anchor. */
export function updateAnalysisNote(project, { id, text, category }) {
  requireAnalysisCondition(typeof text === 'string' && text.trim(), 'Write a note before saving.');
  requireAnalysisCondition((project.notes ?? []).some(item => item.id === id), 'Choose a known note.');
  requireAnalysisCondition(category === undefined || ANALYSIS_NOTE_CATEGORIES.some(item => item.id === category), 'Choose a supported note category.');
  return { ...project, notes: project.notes.map(item => item.id === id
    ? { ...item, text: text.trim(), ...(category ? { category } : {}) } : item) };
}

/** Identify a reusable, source-anchored constituent without assigning its tokens again.
 * A constituent can subsequently realize a role explicitly in one proposition and
 * implicitly (elliptically) in any number of others.
 * @param {AnalysisProject} project Current document.
 * @param {AnalysisConstituent} input Constituent identity and source tokens.
 * @returns {AnalysisProject}
 */
export function addAnalysisConstituent(project, { id, tokenIds, label = '', grammaticalCategory, provenance }) {
  const unit = adaptAnalysisPassage(project.passage);
  requireAnalysisCondition(typeof id === 'string' && id.trim() && !analysisEntityIds(project).includes(id), 'Constituent ID must be unique.');
  requireAnalysisCondition(typeof label === 'string', 'Constituent label must be text.');
  requireAnalysisCondition(Array.isArray(tokenIds), 'A syntactic unit requires an ordered source-token array.');
  const suppliedImplicit = tokenIds.length === 0;
  requireAnalysisCondition(!suppliedImplicit || label.trim(), 'A supplied implicit syntactic unit requires a readable label.');
  requireAnalysisCondition(!suppliedImplicit || typeof grammaticalCategory === 'string' && grammaticalCategory.trim(),
    'A supplied implicit syntactic unit requires a grammatical category.');
  requireAnalysisCondition(!suppliedImplicit || provenance?.kind === 'user-supplied',
    'A supplied implicit syntactic unit requires explicit provenance.');
  const known = new Set(unit.tokens.map(token => token.id));
  requireAnalysisCondition(new Set(tokenIds).size === tokenIds.length && tokenIds.every(id => known.has(id)),
    'Constituent tokens must be unique words from this source passage.');
  return { ...project, constituents: [...(project.constituents ?? []), { id, tokenIds: [...tokenIds], label: label.trim(),
    ...(suppliedImplicit ? { grammaticalCategory: grammaticalCategory.trim(),
      provenance: { kind: 'user-supplied', ...(provenance.note ? { note: String(provenance.note).trim() } : {}) } } : {}) }] };
}

/** Create a proposition-specific recovered occurrence referring to one canonical source-anchored unit. */
export function addRecoveredAnalysisElement(project, { id, propositionId, sourceTokenId, constituentId, label }) {
  requireAnalysisCondition(typeof id === 'string' && id.trim() && !analysisEntityIds(project).includes(id),
    'Recovered element ID must be unique.');
  requireAnalysisCondition(project.propositions.some(item => item.id === propositionId), 'Choose a target proposition.');
  const token = adaptAnalysisPassage(project.passage).tokens.find(item => item.id === sourceTokenId);
  requireAnalysisCondition(token, 'Choose a source word to recover.');
  let next = project;
  let unitId = constituentId;
  if (unitId) {
    const unit = project.constituents.find(item => item.id === unitId);
    requireAnalysisCondition(unit?.tokenIds.includes(sourceTokenId), 'The recovered syntactic unit must be anchored by the chosen source word.');
  } else {
    const existing = project.constituents.find(item => item.tokenIds.length === 1 && item.tokenIds[0] === sourceTokenId);
    unitId = existing?.id ?? `${id}:unit`;
    if (!existing) next = addAnalysisConstituent(next, { id: unitId, tokenIds: [sourceTokenId], label: label || token.text });
  }
  requireAnalysisCondition(!(next.recoveredElements ?? []).some(item => item.propositionId === propositionId
    && item.constituentId === unitId), 'That element is already recovered in this proposition.');
  return { ...next, recoveredElements: [...(next.recoveredElements ?? []), {
    id, propositionId, sourceTokenId, constituentId: unitId, label: String(label || token.text),
    provenance: { kind: 'recovered-from-source', sourceTokenId },
  }] };
}

export function removeRecoveredAnalysisElement(project, id) {
  const recovered = (project.recoveredElements ?? []).find(item => item.id === id);
  requireAnalysisCondition(recovered, 'Choose a known recovered element.');
  requireAnalysisCondition(!(project.dependencies ?? []).some(item => item.propositionId === recovered.propositionId
    && (item.modifierId === recovered.constituentId || item.targetId === recovered.constituentId)),
  'Remove dependencies involving this recovered element first.');
  return { ...project, recoveredElements: project.recoveredElements.filter(item => item.id !== id),
    propositions: project.propositions.map(item => item.id === recovered.propositionId
      ? { ...item, constituentRoles: (item.constituentRoles ?? []).filter(role => role.constituentId !== recovered.constituentId) } : item) };
}

/** Rename a reusable constituent without changing its source anchors or role references. */
export function updateAnalysisConstituent(project, { id, label }) {
  requireAnalysisCondition(typeof label === 'string' && label.trim(), 'Give the constituent a name.');
  requireAnalysisCondition((project.constituents ?? []).some(item => item.id === id), 'Choose a known constituent.');
  return { ...project, constituents: project.constituents.map(item => item.id === id
    ? { ...item, label: label.trim() } : item) };
}

/** Remove only an unreferenced constituent so grammatical assertions cannot dangle. */
export function removeAnalysisConstituent(project, id) {
  requireAnalysisCondition((project.constituents ?? []).some(item => item.id === id), 'Choose a known constituent.');
  const used = project.propositions.some(proposition =>
    (proposition.constituentRoles ?? []).some(role => role.constituentId === id));
  requireAnalysisCondition(!used, 'Remove this constituent from every proposition role before deleting it.');
  requireAnalysisCondition(!(project.dependencies ?? []).some(item => item.modifierId === id || item.targetId === id),
    'Remove grammatical dependencies involving this constituent before deleting it.');
  requireAnalysisCondition(!(project.participialAnalyses ?? []).some(item => item.constituentId === id),
    'Remove participial function analyses involving this constituent before deleting it.');
  return { ...project, constituents: project.constituents.filter(item => item.id !== id),
    notes: (project.notes ?? []).filter(item => item.targetType !== 'constituent' || item.targetId !== id),
    analysisProposals: (project.analysisProposals ?? []).map(item => item.acceptedEntityId === id
      ? Object.freeze(Object.fromEntries(Object.entries({ ...item, status: 'proposed' }).filter(([key]) => key !== 'acceptedEntityId'))) : item) };
}

export const MODIFIER_FUNCTIONS = Object.freeze([
  { id: 'general', label: 'General dependent' }, { id: 'determiner', label: 'Determiner' },
  { id: 'complement', label: 'Complement' }, { id: 'adverbial', label: 'Adverbial modifier' },
  { id: 'attributive', label: 'Attributive adjective' },
  { id: 'predicative', label: 'Predicative adjective' }, { id: 'substantive', label: 'Substantive adjective' },
]);

export const PARTICIPIAL_FUNCTIONS = Object.freeze([
  { id: 'adjectival-attributive', category: 'Adjectival', label: 'Attributive', description: 'The participle attributes a quality to an expressed nominal.' },
  { id: 'adjectival-predicative', category: 'Adjectival', label: 'Predicative', description: 'The participle predicates a quality of a nominal.' },
  { id: 'substantival', category: 'Substantival', label: 'Substantival', description: 'The participle functions as a nominal expression.' },
  { id: 'adverbial-temporal', category: 'Adverbial', label: 'Temporal', description: 'The participial construction supplies a temporal circumstance.' },
  { id: 'adverbial-causal', category: 'Adverbial', label: 'Causal', description: 'The participial construction supplies a cause or reason.' },
  { id: 'adverbial-conditional', category: 'Adverbial', label: 'Conditional', description: 'The participial construction supplies a condition.' },
  { id: 'adverbial-concessive', category: 'Adverbial', label: 'Concessive', description: 'The participial construction supplies a concession.' },
  { id: 'adverbial-purpose', category: 'Adverbial', label: 'Purpose', description: 'The participial construction supplies an intended purpose.' },
  { id: 'adverbial-result', category: 'Adverbial', label: 'Result', description: 'The participial construction supplies a result.' },
  { id: 'adverbial-means', category: 'Adverbial', label: 'Means', description: 'The participial construction supplies the means by which an action occurs.' },
  { id: 'adverbial-manner', category: 'Adverbial', label: 'Manner', description: 'The participial construction supplies manner.' },
  { id: 'adverbial-attendant-circumstance', category: 'Adverbial', label: 'Attendant circumstance', description: 'The participial construction presents an accompanying circumstance.' },
  { id: 'supplementary', category: 'Verbal', label: 'Supplementary', description: 'The participle supplements another verbal expression.' },
  { id: 'periphrastic', category: 'Verbal', label: 'Periphrastic', description: 'The participle combines with an auxiliary in a periphrastic verbal construction.' },
]);

function validateParticipialFunctionAnalysis(project, { id, propositionId, constituentId, candidateFunctionIds, status = 'unresolved', note = '' }, editingId = null) {
  requireAnalysisCondition(typeof id === 'string' && id.trim() && (id === editingId || !analysisEntityIds(project).includes(id)),
    'Participial analysis ID must be unique.');
  const proposition = project.propositions.find(item => item.id === propositionId);
  requireAnalysisCondition(proposition, 'Choose a known proposition.');
  requireAnalysisCondition(project.constituents.some(item => item.id === constituentId), 'Choose a known constituent.');
  requireAnalysisCondition((proposition.constituentRoles ?? []).some(item => item.constituentId === constituentId),
    'Assign the participial constituent to this proposition first.');
  requireAnalysisCondition(Array.isArray(candidateFunctionIds) && candidateFunctionIds.length > 0
    && new Set(candidateFunctionIds).size === candidateFunctionIds.length
    && candidateFunctionIds.every(candidate => PARTICIPIAL_FUNCTIONS.some(item => item.id === candidate)),
  'Choose one or more supported participial functions.');
  requireAnalysisCondition(['unresolved', 'accepted'].includes(status), 'Choose unresolved or accepted status.');
  requireAnalysisCondition(status !== 'accepted' || candidateFunctionIds.length === 1,
    'An accepted participial analysis must identify exactly one function; retain multiple candidates as unresolved.');
  requireAnalysisCondition(typeof note === 'string', 'Participial analysis note must be text.');
  return { id, propositionId, constituentId, candidateFunctionIds: [...candidateFunctionIds], status,
    ...(note.trim() ? { note: note.trim() } : {}) };
}

/** Record one or more competing readings without treating morphology as a unique syntactic answer. */
export function addParticipialFunctionAnalysis(project, input) {
  const analysis = validateParticipialFunctionAnalysis(project, input);
  requireAnalysisCondition(!(project.participialAnalyses ?? []).some(item => item.propositionId === analysis.propositionId
    && item.constituentId === analysis.constituentId), 'That constituent already has a participial function analysis in this proposition.');
  return { ...project, participialAnalyses: [...(project.participialAnalyses ?? []), analysis] };
}

export function updateParticipialFunctionAnalysis(project, input) {
  requireAnalysisCondition((project.participialAnalyses ?? []).some(item => item.id === input.id), 'Choose a known participial function analysis.');
  const without = { ...project, participialAnalyses: project.participialAnalyses.filter(item => item.id !== input.id) };
  const analysis = validateParticipialFunctionAnalysis(without, input, input.id);
  requireAnalysisCondition(!without.participialAnalyses.some(item => item.propositionId === analysis.propositionId
    && item.constituentId === analysis.constituentId), 'That constituent already has a participial function analysis in this proposition.');
  return { ...project, participialAnalyses: project.participialAnalyses.map(item => item.id === input.id ? analysis : item) };
}

export function removeParticipialFunctionAnalysis(project, id) {
  requireAnalysisCondition((project.participialAnalyses ?? []).some(item => item.id === id), 'Choose a known participial function analysis.');
  return { ...project, participialAnalyses: project.participialAnalyses.filter(item => item.id !== id) };
}

/** Assert what a modifier modifies and how an adjective functions in one proposition. */
export function addAnalysisDependency(project, { id, propositionId, modifierId, targetId, function: modifierFunction = 'general' }) {
  requireAnalysisCondition(typeof id === 'string' && id.trim() && !analysisEntityIds(project).includes(id), 'Dependency ID must be unique.');
  requireAnalysisCondition(project.propositions.some(item => item.id === propositionId), 'Choose a known proposition.');
  requireAnalysisCondition(MODIFIER_FUNCTIONS.some(item => item.id === modifierFunction), 'Choose a supported modifier function.');
  const known = new Set(project.constituents.map(item => item.id));
  requireAnalysisCondition(known.has(modifierId), 'Choose a known modifier constituent.');
  requireAnalysisCondition(modifierFunction === 'substantive' ? !targetId : known.has(targetId) && targetId !== modifierId,
    modifierFunction === 'substantive' ? 'A substantive adjective does not modify another constituent.' : 'Choose a different known target constituent.');
  const proposition = project.propositions.find(item => item.id === propositionId);
  for (const constituentId of [modifierId, targetId].filter(Boolean)) {
    const constituent = project.constituents.find(item => item.id === constituentId);
    const textuallyPresent = constituent.tokenIds.length > 0
      && constituent.tokenIds.every(tokenId => proposition.tokenIds.includes(tokenId));
    const recoveredHere = (project.recoveredElements ?? []).some(item => item.propositionId === propositionId
      && item.constituentId === constituentId);
    const suppliedHere = !constituent.tokenIds.length && (proposition.constituentRoles ?? [])
      .some(item => item.constituentId === constituentId && item.realization === 'implicit');
    requireAnalysisCondition(textuallyPresent || recoveredHere || suppliedHere,
      'Dependency units must be explicit or recovered inside the proposition.');
  }
  requireAnalysisCondition(!(project.dependencies ?? []).some(item => item.propositionId === propositionId
    && item.modifierId === modifierId && item.targetId === targetId), 'That syntactic dependency already exists.');
  if (targetId) {
    const outgoing = new Map();
    for (const item of (project.dependencies ?? []).filter(candidate => candidate.propositionId === propositionId && candidate.targetId)) {
      outgoing.set(item.modifierId, [...(outgoing.get(item.modifierId) ?? []), item.targetId]);
    }
    const reaches = (cursor, sought, visited = new Set()) => {
      if (cursor === sought) return true;
      if (visited.has(cursor)) return false;
      visited.add(cursor);
      return (outgoing.get(cursor) ?? []).some(next => reaches(next, sought, visited));
    };
    requireAnalysisCondition(!reaches(targetId, modifierId), 'A syntactic dependency cannot create a cycle.');
  }
  return { ...project, dependencies: [...(project.dependencies ?? []),
    { id, propositionId, modifierId, ...(targetId ? { targetId } : {}), function: modifierFunction }] };
}

function ensureTokenSyntacticUnit(project, tokenId, id, preferContaining = false) {
  const candidates = (project.constituents ?? []).filter(item => item.tokenIds.includes(tokenId))
    .sort((a, b) => b.tokenIds.length - a.tokenIds.length);
  const existing = preferContaining ? candidates[0] : candidates.find(item => item.tokenIds.length === 1);
  if (existing) return { project, constituentId: existing.id };
  const token = adaptAnalysisPassage(project.passage).tokens.find(item => item.id === tokenId);
  requireAnalysisCondition(token, 'Choose a source token for the syntactic unit.');
  const next = addAnalysisConstituent(project, { id, tokenIds: [tokenId], label: token.text });
  return { project: next, constituentId: id };
}

/** Apply one explicitly labeled semantic canvas target without persisting UI vocabulary. */
export function applyAnalysisSemanticDrop(project, input) {
  const { propositionId, tokenId, target } = input;
  const proposition = project.propositions.find(item => item.id === propositionId);
  requireAnalysisCondition(proposition?.tokenIds.includes(tokenId), 'Drop a word within its proposition.');
  if (target.kind === 'anchor') {
    if ((proposition.anchors ?? []).some(item => item.tokenId === tokenId && item.kind === 'connective')) return project;
    return addAnalysisPropositionAnchor(project, { propositionId, tokenId });
  }
  if (target.kind === 'role') {
    requireAnalysisCondition(['subject', 'predicate', 'object'].includes(target.role), 'Choose a supported grammatical-function target.');
    const ensured = ensureTokenSyntacticUnit(project, tokenId, input.constituentId, true);
    const current = ensured.project.propositions.find(item => item.id === propositionId);
    if ((current.constituentRoles ?? []).some(item => item.constituentId === ensured.constituentId && item.role === target.role)) return ensured.project;
    return attachAnalysisConstituent(ensured.project, { propositionId, constituentId: ensured.constituentId,
      role: target.role, realization: 'explicit' });
  }
  requireAnalysisCondition(target.kind === 'dependency' && target.governorTokenId !== tokenId,
    'Choose a different word as the syntactic governor.');
  requireAnalysisCondition(proposition.tokenIds.includes(target.governorTokenId), 'Choose a governor inside the same proposition.');
  // A single-word drag means that word, even when an older composite constituent
  // also contains it. Multiword dependency moves are represented by explicit
  // multi-selection, not inferred from retained constituent records.
  let ensured = ensureTokenSyntacticUnit(project, tokenId, input.constituentId);
  const dependentId = ensured.constituentId;
  ensured = ensureTokenSyntacticUnit(ensured.project, target.governorTokenId, input.governorConstituentId);
  const dependent = ensured.project.constituents.find(item => item.id === dependentId);
  requireAnalysisCondition(!dependent.tokenIds.includes(target.governorTokenId),
    'That candidate governor is already inside the moving phrase. Move the phrase as a selected block, or remove/revise its existing internal dependency before choosing one of its words as governor.');
  if ((ensured.project.dependencies ?? []).some(item => item.propositionId === propositionId
    && item.modifierId === dependentId && item.targetId === ensured.constituentId)) return ensured.project;
  let next = addAnalysisDependency(ensured.project, { id: input.dependencyId, propositionId, modifierId: dependentId,
    targetId: ensured.constituentId, function: target.function ?? 'general' });
  if (target.mode === 'inline') {
    const governor = next.constituents.find(item => item.id === ensured.constituentId);
    const unit = adaptAnalysisPassage(next.passage);
    const phraseTokenIds = [...new Set([...dependent.tokenIds, ...governor.tokenIds])]
      .sort((a, b) => unit.tokens.findIndex(token => token.id === a) - unit.tokens.findIndex(token => token.id === b));
    if (!next.constituents.some(item => item.tokenIds.length === phraseTokenIds.length
      && item.tokenIds.every((id, index) => id === phraseTokenIds[index]))) {
      const label = unit.tokens.filter(token => phraseTokenIds.includes(token.id)).map(token => token.text).join(' ');
      next = addAnalysisConstituent(next, { id: input.phraseConstituentId, tokenIds: phraseTokenIds, label });
    }
  }
  return next;
}

/** Apply a slot or dependency drop where either endpoint may be a recovered occurrence. */
export function applyRecoveredElementDrop(project, { propositionId, movedId, target, constituentId, governorConstituentId, dependencyId }) {
  const recovered = (project.recoveredElements ?? []).find(item => item.id === movedId);
  requireAnalysisCondition(recovered?.propositionId === propositionId, 'Choose a recovered element in this proposition.');
  if (target.kind === 'role') return attachAnalysisConstituent(project, { propositionId,
    constituentId: recovered.constituentId, role: target.role, realization: 'implicit' });
  requireAnalysisCondition(target.kind === 'dependency', 'Recovered elements can fill roles or grammatical dependencies.');
  let next = project;
  const governorRecovered = (project.recoveredElements ?? []).find(item => item.id === target.governorTokenId);
  let governorId = governorRecovered?.constituentId;
  if (!governorId) {
    const ensured = ensureTokenSyntacticUnit(next, target.governorTokenId, governorConstituentId);
    next = ensured.project; governorId = ensured.constituentId;
  }
  if ((next.dependencies ?? []).some(item => item.propositionId === propositionId
    && item.modifierId === recovered.constituentId && item.targetId === governorId)) return next;
  return addAnalysisDependency(next, { id: dependencyId, propositionId, modifierId: recovered.constituentId,
    targetId: governorId, function: target.function ?? 'general' });
}

/** Attach a source word to a recovered governor without duplicating either source token. */
export function attachTokenToRecoveredGovernor(project, { propositionId, tokenId, recoveredId, constituentId, dependencyId, function: dependencyFunction = 'general' }) {
  const recovered = (project.recoveredElements ?? []).find(item => item.id === recoveredId && item.propositionId === propositionId);
  requireAnalysisCondition(recovered, 'Choose a recovered governor in this proposition.');
  const ensured = ensureTokenSyntacticUnit(project, tokenId, constituentId, true);
  return addAnalysisDependency(ensured.project, { id: dependencyId, propositionId, modifierId: ensured.constituentId,
    targetId: recovered.constituentId, function: dependencyFunction });
}

export function updateAnalysisDependency(project, { id, propositionId, modifierId, targetId, function: modifierFunction }) {
  requireAnalysisCondition((project.dependencies ?? []).some(item => item.id === id), 'Choose a known grammatical dependency.');
  const without = { ...project, dependencies: project.dependencies.filter(item => item.id !== id) };
  const revised = addAnalysisDependency(without, { id, propositionId, modifierId, targetId, function: modifierFunction }).dependencies.at(-1);
  return { ...project, dependencies: project.dependencies.map(item => item.id === id ? revised : item) };
}

export function removeAnalysisDependency(project, id) {
  requireAnalysisCondition((project.dependencies ?? []).some(item => item.id === id), 'Choose a known grammatical dependency.');
  const dependencyModes = { ...(project.layout?.dependencyModes ?? {}) };
  delete dependencyModes[id];
  return { ...project, dependencies: project.dependencies.filter(item => item.id !== id),
    ...(project.layout ? { layout: { ...project.layout, dependencyModes } } : {}) };
}

export const SYNTACTIC_LINK_TYPES = Object.freeze([
  { id: 'coordination', label: 'Coordination', sourceRole: 'first coordinate', targetRole: 'second coordinate',
    description: 'The two textual spans are coordinated grammatical members; endpoint order records source order, not semantic direction.' },
  { id: 'subordination', label: 'Subordination', sourceRole: 'subordinate span', targetRole: 'governing span',
    description: 'The source textual span is grammatically subordinate to the target textual span.' },
]);

function validateSyntacticConstructionLink(project, { id, from, to, type }, editingId = null) {
  requireAnalysisCondition(typeof id === 'string' && id.trim() && (id === editingId || !analysisEntityIds(project).includes(id)),
    'Syntactic link ID must be unique.');
  const known = new Set(project.propositions.map(item => item.id));
  requireAnalysisCondition(known.has(from) && known.has(to) && from !== to, 'Choose two different proposition spans.');
  requireAnalysisCondition(SYNTACTIC_LINK_TYPES.some(item => item.id === type), 'Choose coordination or subordination.');
  return { id, from, to, type };
}

/** Relate textual spans grammatically without creating or changing a discourse relation. */
export function addSyntacticConstructionLink(project, input) {
  const link = validateSyntacticConstructionLink(project, input);
  requireAnalysisCondition(!(project.syntacticLinks ?? []).some(item => item.from === link.from && item.to === link.to && item.type === link.type),
    'That grammatical construction link already exists.');
  return { ...project, syntacticLinks: [...(project.syntacticLinks ?? []), link] };
}

export function updateSyntacticConstructionLink(project, input) {
  requireAnalysisCondition((project.syntacticLinks ?? []).some(item => item.id === input.id), 'Choose a known grammatical construction link.');
  const without = { ...project, syntacticLinks: project.syntacticLinks.filter(item => item.id !== input.id) };
  const link = validateSyntacticConstructionLink(without, input, input.id);
  requireAnalysisCondition(!without.syntacticLinks.some(item => item.from === link.from && item.to === link.to && item.type === link.type),
    'That grammatical construction link already exists.');
  return { ...project, syntacticLinks: project.syntacticLinks.map(item => item.id === input.id ? link : item) };
}

export function removeSyntacticConstructionLink(project, id) {
  requireAnalysisCondition((project.syntacticLinks ?? []).some(item => item.id === id), 'Choose a known grammatical construction link.');
  return { ...project, syntacticLinks: project.syntacticLinks.filter(item => item.id !== id) };
}

/** Reference one reusable constituent from a proposition role.
 * @param {AnalysisProject} project Current document.
 * @param {{propositionId:string,constituentId:string,role:string,realization?:'explicit'|'implicit'}} input Role assertion.
 * @returns {AnalysisProject}
 */
export function attachAnalysisConstituent(project, { propositionId, constituentId, role, realization = 'implicit' }) {
  requireAnalysisCondition(['explicit', 'implicit'].includes(realization), 'Realization must be explicit or implicit.');
  requireAnalysisCondition(typeof role === 'string' && role.trim(), 'Name the constituent role.');
  requireAnalysisCondition((project.constituents ?? []).some(item => item.id === constituentId), 'Choose a known constituent.');
  const proposition = project.propositions.find(item => item.id === propositionId);
  requireAnalysisCondition(proposition, 'Choose a known proposition.');
  const constituent = project.constituents.find(item => item.id === constituentId);
  requireAnalysisCondition(realization !== 'explicit' || constituent.tokenIds.length > 0
    && constituent.tokenIds.every(id => proposition.tokenIds.includes(id)),
    'An explicit role must be anchored inside the proposition; use implicit when reusing it elsewhere.');
  const roles = proposition.constituentRoles ?? [];
  requireAnalysisCondition(!roles.some(item => item.constituentId === constituentId && item.role === role.trim()),
    'That constituent already fills this role in the proposition.');
  const assertion = { constituentId, role: role.trim(), realization };
  return { ...project, propositions: project.propositions.map(item => item.id === propositionId
    ? { ...item, constituentRoles: [...roles, assertion] } : item) };
}

/** Remove one role assertion while retaining the reusable constituent for other propositions. */
export function detachAnalysisConstituent(project, { propositionId, constituentId, role }) {
  const proposition = project.propositions.find(item => item.id === propositionId);
  requireAnalysisCondition(proposition, 'Choose a known proposition.');
  const roles = proposition.constituentRoles ?? [];
  requireAnalysisCondition(roles.some(item => item.constituentId === constituentId && item.role === role),
    'Choose a known constituent role.');
  requireAnalysisCondition(!(project.dependencies ?? []).some(item => item.propositionId === propositionId
    && (item.modifierId === constituentId || item.targetId === constituentId)),
  'Remove the grammatical dependency involving this constituent before detaching its role.');
  requireAnalysisCondition(!(project.participialAnalyses ?? []).some(item => item.propositionId === propositionId
    && item.constituentId === constituentId),
  'Remove the participial function analysis before detaching this constituent role.');
  return { ...project, propositions: project.propositions.map(item => item.id === propositionId
    ? { ...item, constituentRoles: roles.filter(assertion =>
      assertion.constituentId !== constituentId || assertion.role !== role) } : item) };
}

/** Mark a source word (normally a conjunction or particle) as a proposition-level cue.
 * Anchors may overlap proposition coverage and never change token assignment.
 * @param {AnalysisProject} project Current document.
 * @param {{propositionId:string,tokenId:string,kind?:'connective',function?:string}} input Anchor assertion.
 * @returns {AnalysisProject}
 */
export function addAnalysisPropositionAnchor(project, { propositionId, tokenId, kind = 'connective', function: anchorFunction = '' }) {
  requireAnalysisCondition(kind === 'connective', 'Only connective anchors are currently supported.');
  requireAnalysisCondition(typeof anchorFunction === 'string', 'Anchor function must be text.');
  const proposition = project.propositions.find(item => item.id === propositionId);
  requireAnalysisCondition(proposition, 'Choose a known proposition.');
  requireAnalysisCondition(adaptAnalysisPassage(project.passage).tokens.some(item => item.id === tokenId), 'Choose a source token as the anchor.');
  const anchors = proposition.anchors ?? [];
  requireAnalysisCondition(!anchors.some(item => item.tokenId === tokenId && item.kind === kind), 'That connective already anchors this proposition.');
  const anchor = { tokenId, kind, function: anchorFunction.trim() };
  return { ...project, propositions: project.propositions.map(item => item.id === propositionId
    ? { ...item, anchors: [...anchors, anchor] } : item) };
}

/** Remove one proposition cue without changing its source token or discourse relations. */
export function removeAnalysisPropositionAnchor(project, { propositionId, tokenId, kind = 'connective' }) {
  const proposition = project.propositions.find(item => item.id === propositionId);
  requireAnalysisCondition(proposition, 'Choose a known proposition.');
  const anchors = proposition.anchors ?? [];
  requireAnalysisCondition(anchors.some(item => item.tokenId === tokenId && item.kind === kind), 'Choose a known proposition anchor.');
  return { ...project, propositions: project.propositions.map(item => item.id === propositionId
    ? { ...item, anchors: anchors.filter(anchor => anchor.tokenId !== tokenId || anchor.kind !== kind) } : item) };
}

export function updateAnalysisPropositionAnchor(project, { propositionId, tokenId, kind = 'connective', function: anchorFunction = '' }) {
  requireAnalysisCondition(typeof anchorFunction === 'string', 'Anchor function must be text.');
  const proposition = project.propositions.find(item => item.id === propositionId);
  requireAnalysisCondition(proposition, 'Choose a known proposition.');
  requireAnalysisCondition((proposition.anchors ?? []).some(item => item.tokenId === tokenId && item.kind === kind),
    'Choose a known proposition anchor.');
  return { ...project, propositions: project.propositions.map(item => item.id === propositionId
    ? { ...item, anchors: item.anchors.map(anchor => anchor.tokenId === tokenId && anchor.kind === kind
      ? { ...anchor, function: anchorFunction.trim() } : anchor) } : item) };
}

function groupBounds(project, group) {
  requireAnalysisCondition(Array.isArray(group.propositionIds), 'Provide an ordered proposition ID array.');
  const positions = group.propositionIds.map(id => project.propositions.findIndex(item => item.id === id));
  requireAnalysisCondition(positions.length >= 2 && positions.every((position, index) => position >= 0 && (!index || position === positions[index - 1] + 1)),
    'A group requires at least two consecutive propositions in source order.');
  return { start: positions[0], end: positions.at(-1) };
}

/** Primary groups form laminar spans: overlap must be full containment, never crossing.
 * @param {AnalysisProject} project Current document.
 * @param {AnalysisGroup} input Proposed group.
 * @returns {AnalysisProject}
 */
export function addAnalysisGroup(project, { id, propositionIds, label = '' }) {
  requireAnalysisCondition(typeof id === 'string' && id.trim() && !analysisEntityIds(project).includes(id), 'Group ID must be unique.');
  requireAnalysisCondition(typeof label === 'string', 'Group label must be text.');
  const range = groupBounds(project, { propositionIds });
  for (const group of project.groups) {
    const other = groupBounds(project, group);
    const disjoint = range.end < other.start || other.end < range.start;
    const contains = range.start <= other.start && range.end >= other.end;
    const inside = other.start <= range.start && other.end >= range.end;
    requireAnalysisCondition(disjoint || contains || inside, 'This group would cross an existing bracket. Choose a nested or disjoint span.');
    requireAnalysisCondition(range.start !== other.start || range.end !== other.end, 'That proposition span already has a group.');
  }
  return { ...project, groups: [...project.groups, { id, propositionIds: [...propositionIds], label: label.trim() }] };
}

/** Revise a discourse-segment label while retaining identity, membership, and nesting. */
export function updateAnalysisGroup(project, { id, label }) {
  requireAnalysisCondition(typeof label === 'string', 'Group label must be text.');
  requireAnalysisCondition(project.groups.some(item => item.id === id), 'Choose a known discourse group.');
  return { ...project, groups: project.groups.map(item => item.id === id ? { ...item, label: label.trim() } : item) };
}

/** Anchor a source cue to a discourse segment without assigning that token again. */
export function addAnalysisGroupAnchor(project, { groupId, tokenId, kind = 'connective', function: anchorFunction = '' }) {
  requireAnalysisCondition(kind === 'connective', 'Only connective anchors are currently supported.');
  requireAnalysisCondition(typeof anchorFunction === 'string', 'Anchor function must be text.');
  requireAnalysisCondition(adaptAnalysisPassage(project.passage).tokens.some(item => item.id === tokenId), 'Choose a source token as the anchor.');
  const group = project.groups.find(item => item.id === groupId);
  requireAnalysisCondition(group, 'Choose a known discourse group.');
  const anchors = group.anchors ?? [];
  requireAnalysisCondition(!anchors.some(item => item.tokenId === tokenId && item.kind === kind), 'That connective already anchors this group.');
  return { ...project, groups: project.groups.map(item => item.id === groupId
    ? { ...item, anchors: [...anchors, { tokenId, kind, function: anchorFunction.trim() }] } : item) };
}

export function removeAnalysisGroupAnchor(project, { groupId, tokenId, kind = 'connective' }) {
  const group = project.groups.find(item => item.id === groupId);
  requireAnalysisCondition(group && (group.anchors ?? []).some(item => item.tokenId === tokenId && item.kind === kind), 'Choose a known group anchor.');
  return { ...project, groups: project.groups.map(item => item.id === groupId
    ? { ...item, anchors: item.anchors.filter(anchor => anchor.tokenId !== tokenId || anchor.kind !== kind) } : item) };
}

/** Remove a group and semantic edges that use it as an endpoint. */
export function removeAnalysisGroup(project, id) {
  requireAnalysisCondition(project.groups.some(item => item.id === id), 'Choose a known discourse group.');
  const relationIds = new Set(project.relations.filter(item => item.from === id || item.to === id).map(item => item.id));
  return { ...project, groups: project.groups.filter(item => item.id !== id),
    relations: project.relations.filter(item => item.from !== id && item.to !== id),
    notes: (project.notes ?? []).filter(item => item.targetType !== 'relation' || !relationIds.has(item.targetId)),
    ...(project.layout ? { layout: { ...project.layout,
      collapsedGroupIds: (project.layout.collapsedGroupIds ?? []).filter(groupId => groupId !== id) } } : {}) };
}

function analysisEndpointIds(project) {
  return new Set([...project.propositions, ...project.groups].map(item => item.id));
}

/** Semantic edges are separate from primary bracket containment. They never force crossing lines.
 * @param {AnalysisProject} project Current document.
 * @param {AnalysisRelation} input Proposed directed edge.
 * @returns {AnalysisProject}
 */
export function addAnalysisRelation(project, { id, from, to, label, type }) {
  const known = analysisEndpointIds(project);
  requireAnalysisCondition(typeof id === 'string' && id.trim() && !analysisEntityIds(project).includes(id), 'Relation ID must be unique.');
  requireAnalysisCondition(known.has(from) && known.has(to) && from !== to, 'Choose two different propositions or discourse groups.');
  const relationType = type ? DISCOURSE_RELATION_TYPES.find(item => item.id === type) : null;
  requireAnalysisCondition(!type || relationType, 'Choose a supported discourse relationship.');
  const resolvedLabel = relationType?.label ?? label;
  requireAnalysisCondition(typeof resolvedLabel === 'string' && resolvedLabel.trim(), 'Describe the directed relation.');
  return { ...project, relations: [...project.relations,
    { id, from, to, label: resolvedLabel.trim(), ...(relationType ? { type: relationType.id } : {}) }] };
}

/** Revise a directed semantic edge while retaining its stable identity. */
export function updateAnalysisRelation(project, { id, from, to, label, type }) {
  const existing = project.relations.find(item => item.id === id);
  requireAnalysisCondition(existing, 'Choose a known discourse relationship.');
  const withoutExisting = { ...project, relations: project.relations.filter(item => item.id !== id) };
  const revised = { ...addAnalysisRelation(withoutExisting, { id, from, to, label, type }).relations.at(-1),
    ...(existing.anchors?.length ? { anchors: existing.anchors } : {}) };
  return { ...project, relations: project.relations.map(item => item.id === id ? revised : item) };
}

/** Anchor a source cue to a discourse edge without changing its semantic type. */
export function addAnalysisRelationAnchor(project, { relationId, tokenId, kind = 'connective', function: anchorFunction = '' }) {
  requireAnalysisCondition(kind === 'connective', 'Only connective anchors are currently supported.');
  requireAnalysisCondition(typeof anchorFunction === 'string', 'Anchor function must be text.');
  requireAnalysisCondition(adaptAnalysisPassage(project.passage).tokens.some(item => item.id === tokenId), 'Choose a source token as the anchor.');
  const relation = project.relations.find(item => item.id === relationId);
  requireAnalysisCondition(relation, 'Choose a known discourse relationship.');
  const anchors = relation.anchors ?? [];
  requireAnalysisCondition(!anchors.some(item => item.tokenId === tokenId && item.kind === kind), 'That connective already anchors this relationship.');
  const anchor = { tokenId, kind, function: anchorFunction.trim() };
  return { ...project, relations: project.relations.map(item => item.id === relationId
    ? { ...item, anchors: [...anchors, anchor] } : item) };
}

export function removeAnalysisRelationAnchor(project, { relationId, tokenId, kind = 'connective' }) {
  const relation = project.relations.find(item => item.id === relationId);
  requireAnalysisCondition(relation, 'Choose a known discourse relationship.');
  requireAnalysisCondition((relation.anchors ?? []).some(item => item.tokenId === tokenId && item.kind === kind),
    'Choose a known relationship anchor.');
  return { ...project, relations: project.relations.map(item => item.id === relationId
    ? { ...item, anchors: item.anchors.filter(anchor => anchor.tokenId !== tokenId || anchor.kind !== kind) } : item) };
}

/** Remove a proposition and its dependent groups/relations, returning its words to staging.
 * @param {AnalysisProject} project Current document.
 * @param {string} id Proposition to remove.
 * @returns {AnalysisProject}
 */
export function removeAnalysisProposition(project, id) {
  const removedGroupIds = new Set(project.groups.filter(group => group.propositionIds.includes(id)).map(group => group.id));
  const removedEndpoints = new Set([id, ...removedGroupIds]);
  const removedRelationIds = new Set(project.relations.filter(item => removedEndpoints.has(item.from) || removedEndpoints.has(item.to)).map(item => item.id));
  const removedDependencyIds = new Set((project.dependencies ?? []).filter(item => item.propositionId === id).map(item => item.id));
  const dependencyModes = Object.fromEntries(Object.entries(project.layout?.dependencyModes ?? {})
    .filter(([dependencyId]) => !removedDependencyIds.has(dependencyId)));
  return { ...project, propositions: project.propositions.filter(item => item.id !== id),
    dependencies: (project.dependencies ?? []).filter(item => item.propositionId !== id),
    syntacticLinks: (project.syntacticLinks ?? []).filter(item => item.from !== id && item.to !== id),
    participialAnalyses: (project.participialAnalyses ?? []).filter(item => item.propositionId !== id),
    groups: project.groups.filter(group => !removedGroupIds.has(group.id)),
    relations: project.relations.filter(item => !removedEndpoints.has(item.from) && !removedEndpoints.has(item.to)),
    notes: (project.notes ?? []).filter(item => !(item.targetType === 'proposition' && item.targetId === id)
      && !(item.targetType === 'relation' && removedRelationIds.has(item.targetId))),
    ...(project.layout ? { layout: { ...project.layout, dependencyModes } } : {}),
    analysisProposals: (project.analysisProposals ?? []).map(item => item.acceptedEntityId === id
      ? Object.freeze(Object.fromEntries(Object.entries({ ...item, status: 'proposed' }).filter(([key]) => key !== 'acceptedEntityId'))) : item) };
}

/** Remove one relationship and annotations that cannot exist without it. */
export function removeAnalysisRelation(project, id) {
  requireAnalysisCondition(project.relations.some(item => item.id === id), 'Choose a known discourse relationship.');
  return { ...project, relations: project.relations.filter(item => item.id !== id),
    notes: (project.notes ?? []).filter(item => item.targetType !== 'relation' || item.targetId !== id) };
}

/** Derive an ordered bracket tree; semantic edges remain a separate graph.
 * @param {AnalysisProject} project Validated analysis.
 * @returns {object[]} Nested groups and proposition leaves in source order.
 */
export function buildAnalysisOutline(project) {
  const groups = project.groups.map(group => ({ ...group, ...groupBounds(project, group), children: [] }));
  const roots = [];
  for (const node of [...groups, ...project.propositions.map((item, index) => ({ ...item, start: index, end: index }))]) {
    const parent = groups.filter(group => group.id !== node.id && group.start <= node.start && group.end >= node.end)
      .sort((a, b) => (a.end - a.start) - (b.end - b.start))[0];
    (parent ? parent.children : roots).push(node);
  }
  const sortChildren = nodes => nodes.sort((a, b) => a.start - b.start).map(node => node.children ? { ...node, children: sortChildren(node.children) } : node);
  return sortChildren(roots);
}

/** Find the undirected connected argument containing one semantic edge. */
export function traceAnalysisArgument(project, relationId) {
  const seed = project.relations.find(item => item.id === relationId);
  requireAnalysisCondition(seed, 'Choose a known discourse relationship.');
  const endpointIds = new Set([seed.from, seed.to]);
  const relationIds = new Set();
  let changed = true;
  while (changed) {
    changed = false;
    for (const relation of project.relations) {
      if (!endpointIds.has(relation.from) && !endpointIds.has(relation.to)) continue;
      if (!relationIds.has(relation.id)) { relationIds.add(relation.id); changed = true; }
      if (!endpointIds.has(relation.from)) { endpointIds.add(relation.from); changed = true; }
      if (!endpointIds.has(relation.to)) { endpointIds.add(relation.to); changed = true; }
    }
  }
  const highlightedPropositions = new Set(project.propositions.filter(item => endpointIds.has(item.id)).map(item => item.id));
  for (const group of project.groups.filter(item => endpointIds.has(item.id))) {
    for (const propositionId of group.propositionIds) highlightedPropositions.add(propositionId);
  }
  return {
    propositionIds: project.propositions.filter(item => highlightedPropositions.has(item.id)).map(item => item.id),
    relationIds: project.relations.filter(item => relationIds.has(item.id)).map(item => item.id),
  };
}
