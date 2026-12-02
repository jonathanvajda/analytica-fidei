// Adapted from ReasonLynx @ontoeagle/indexeddb-data-management records.js.
// The application vendors only the ProjectRecord and ArtifactRecord contract needed here.
import { createValidationError } from './storage-error.js';

function requireObject(value, name) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw createValidationError(`${name} must be an object.`);
}

function requireString(value, name) {
  if (typeof value !== 'string' || !value.trim()) throw createValidationError(`${name} must be a non-empty string.`);
  return value.trim();
}

function strings(values, name) {
  if (values == null) return [];
  if (!Array.isArray(values)) throw createValidationError(`${name} must be an array.`);
  return [...new Set(values.map(value => String(value ?? '').trim()).filter(Boolean))];
}

function metadata(value) {
  if (value == null) return {};
  requireObject(value, 'metadata');
  return structuredClone(value);
}

/** ReasonLynx-compatible ProjectRecord normalization. */
export function normalizeProjectRecord(record, { now = () => new Date().toISOString() } = {}) {
  requireObject(record, 'project record');
  const label = requireString(record.label ?? 'Untitled project', 'project.label');
  const projectId = requireString(record.projectId, 'project.projectId');
  const createdAt = record.createdAt || now();
  return { projectId, label, createdAt, updatedAt: record.updatedAt || createdAt,
    storageBackend: record.storageBackend || 'indexeddb', activeArtifactId: record.activeArtifactId || null,
    tags: strings(record.tags, 'project.tags'), metadata: metadata(record.metadata) };
}

/** ReasonLynx-compatible ArtifactRecord normalization. Payload is stored separately by the shared contract. */
export function normalizeArtifactRecord(record, { now = () => new Date().toISOString() } = {}) {
  requireObject(record, 'artifact record');
  const projectId = requireString(record.projectId, 'artifact.projectId');
  const artifactId = requireString(record.artifactId, 'artifact.artifactId');
  const artifactKind = requireString(record.artifactKind, 'artifact.artifactKind');
  const role = requireString(record.role || 'source', 'artifact.role');
  const label = requireString(record.label || artifactKind, 'artifact.label');
  const createdAt = record.createdAt || now();
  const provenance = record.provenance && typeof record.provenance === 'object' ? structuredClone(record.provenance) : {};
  provenance.derivedFrom = strings(provenance.derivedFrom, 'artifact.provenance.derivedFrom');
  return { artifactId, projectId, artifactKind, role, label, mediaType: record.mediaType || '',
    extension: record.extension || '', createdAt, updatedAt: record.updatedAt || createdAt,
    source: record.source && typeof record.source === 'object' ? structuredClone(record.source) : {},
    storageRef: record.storageRef && typeof record.storageRef === 'object' ? structuredClone(record.storageRef) : null,
    provenance, summary: record.summary && typeof record.summary === 'object' ? structuredClone(record.summary) : {} };
}
