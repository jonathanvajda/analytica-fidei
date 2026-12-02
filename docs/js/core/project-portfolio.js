import { restoreAnalysisProject } from './project.js';
import { normalizeArtifactRecord, normalizeProjectRecord } from '../vendor/indexeddb/project-records.js';

export const ANALYSIS_ARTIFACT_KIND = 'discourse-analysis';
export const ANALYSIS_PORTFOLIO_KIND = 'analytica-fidei-project';
export const ANALYSIS_PORTFOLIO_SCHEMA_VERSION = 1;

function stableValue(value) {
  if (Array.isArray(value)) return value.map(stableValue);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, stableValue(value[key])]));
  return value;
}

export function fingerprintAnalysisPayload(input) {
  return JSON.stringify(stableValue(restoreAnalysisProject(input)));
}

function summarizeAnalysis(payload) {
  return { sourceId: payload.passage.source.sourceId, unitKey: payload.passage.unitKey,
    propositionCount: payload.propositions.length, relationCount: payload.relations.length };
}

export function createAnalysisPortfolio({ projectId, label, analysis, artifactId = analysis.id, now }) {
  const payload = restoreAnalysisProject(analysis);
  const project = normalizeProjectRecord({ projectId, label, activeArtifactId: artifactId,
    tags: ['discourse-analysis'], metadata: { application: 'analytica-fidei' } }, { now });
  const artifact = normalizeArtifactRecord({ artifactId, projectId, artifactKind: ANALYSIS_ARTIFACT_KIND,
    role: 'source', label: payload.name, mediaType: 'application/json', extension: '.json',
    source: structuredClone(payload.passage.source), summary: summarizeAnalysis(payload) }, { now });
  return { project, artifacts: [{ ...artifact, payload }] };
}

export function restoreAnalysisPortfolio(input) {
  if (input?.kind !== ANALYSIS_PORTFOLIO_KIND || input.schemaVersion !== ANALYSIS_PORTFOLIO_SCHEMA_VERSION) {
    throw new Error('Unsupported project portfolio format.');
  }
  const project = normalizeProjectRecord(input.project);
  if (!Array.isArray(input.artifacts) || !input.artifacts.length) throw new Error('A project portfolio requires at least one analysis artifact.');
  const ids = new Set();
  const artifacts = input.artifacts.map(record => {
    const artifact = normalizeArtifactRecord(record);
    if (artifact.projectId !== project.projectId || artifact.artifactKind !== ANALYSIS_ARTIFACT_KIND || ids.has(artifact.artifactId)) {
      throw new Error('Project artifacts must be unique discourse analyses owned by the project.');
    }
    ids.add(artifact.artifactId);
    const payload = restoreAnalysisProject(record.payload);
    if (payload.id !== artifact.artifactId) throw new Error('Analysis payload identity must match its artifact identity.');
    return { ...artifact, payload };
  });
  if (!ids.has(project.activeArtifactId)) throw new Error('The active analysis must belong to the project.');
  return { project, artifacts };
}

export function exportAnalysisPortfolio(portfolio) {
  const restored = restoreAnalysisPortfolio({ kind: ANALYSIS_PORTFOLIO_KIND,
    schemaVersion: ANALYSIS_PORTFOLIO_SCHEMA_VERSION, ...portfolio });
  return { kind: ANALYSIS_PORTFOLIO_KIND, schemaVersion: ANALYSIS_PORTFOLIO_SCHEMA_VERSION,
    project: restored.project, artifacts: restored.artifacts };
}

export function addAnalysisArtifact(portfolio, analysis, { artifactId = analysis.id, now } = {}) {
  const current = restoreAnalysisPortfolio({ kind: ANALYSIS_PORTFOLIO_KIND,
    schemaVersion: ANALYSIS_PORTFOLIO_SCHEMA_VERSION, ...portfolio });
  if (current.artifacts.some(item => item.artifactId === artifactId)) throw new Error('Analysis artifact ID must be unique.');
  const payload = restoreAnalysisProject({ ...analysis, id: artifactId });
  const artifact = normalizeArtifactRecord({ artifactId, projectId: current.project.projectId,
    artifactKind: ANALYSIS_ARTIFACT_KIND, role: 'source', label: payload.name,
    mediaType: 'application/json', extension: '.json', source: payload.passage.source,
    summary: summarizeAnalysis(payload) }, { now });
  return { project: normalizeProjectRecord({ ...current.project, activeArtifactId: artifactId,
    updatedAt: now?.() || new Date().toISOString() }), artifacts: [...current.artifacts, { ...artifact, payload }] };
}

export function updateAnalysisArtifact(portfolio, analysis, { now } = {}) {
  const current = restoreAnalysisPortfolio({ kind: ANALYSIS_PORTFOLIO_KIND,
    schemaVersion: ANALYSIS_PORTFOLIO_SCHEMA_VERSION, ...portfolio });
  const index = current.artifacts.findIndex(item => item.artifactId === analysis.id);
  if (index < 0) throw new Error('Choose an analysis artifact in the active project.');
  const payload = restoreAnalysisProject(analysis);
  const artifacts = current.artifacts.map((item, position) => position === index
    ? { ...item, label: payload.name, updatedAt: now?.() || new Date().toISOString(),
      source: structuredClone(payload.passage.source), summary: summarizeAnalysis(payload), payload } : item);
  return { project: normalizeProjectRecord({ ...current.project, activeArtifactId: payload.id,
    updatedAt: now?.() || new Date().toISOString() }), artifacts };
}

export function activateAnalysisArtifact(portfolio, artifactId, { now } = {}) {
  const current = restoreAnalysisPortfolio({ kind: ANALYSIS_PORTFOLIO_KIND,
    schemaVersion: ANALYSIS_PORTFOLIO_SCHEMA_VERSION, ...portfolio });
  if (!current.artifacts.some(item => item.artifactId === artifactId)) throw new Error('Choose an analysis in this project.');
  return { ...current, project: normalizeProjectRecord({ ...current.project, activeArtifactId: artifactId,
    updatedAt: now?.() || new Date().toISOString() }) };
}

export function planLegacyAnalysisMigration(legacyRecords, existingPortfolios = [], { now } = {}) {
  const existingLegacyIds = new Set(existingPortfolios.flatMap(item => item.artifacts)
    .map(item => item.provenance?.legacyAnalysisId).filter(Boolean));
  const portfolios = [];
  const report = { migrated: 0, skipped: 0, failed: 0, failures: [] };
  for (const record of legacyRecords) {
    if (existingLegacyIds.has(record?.id)) { report.skipped += 1; continue; }
    try {
      const restored = restoreAnalysisProject(record);
      const portfolio = createAnalysisPortfolio({ projectId: `project:${restored.id}`, label: restored.name,
        analysis: restored, now });
      portfolio.artifacts[0].provenance = { ...portfolio.artifacts[0].provenance,
        legacyAnalysisId: restored.id, legacyDatabase: 'discourse-analysis', legacyStore: 'projects',
        verifiedFingerprint: fingerprintAnalysisPayload(restored) };
      if (fingerprintAnalysisPayload(portfolio.artifacts[0].payload) !== fingerprintAnalysisPayload(restored)) {
        throw new Error('Migrated payload fingerprint did not match the legacy analysis.');
      }
      portfolios.push(portfolio); report.migrated += 1;
    } catch (error) { report.failed += 1; report.failures.push({ id: record?.id ?? null, message: error.message }); }
  }
  return { portfolios, report };
}
