const LABELS = Object.freeze({
  lemma: 'Lemma',
  morphology: 'Morphology',
  partOfSpeech: 'Part of speech',
  gloss: 'Gloss',
  lexicalReference: 'Lexical reference',
  readingAlternative: 'Reading alternative',
});

function displayValue(value) {
  if (typeof value === 'string') return value;
  if (value === null) return 'Unavailable';
  if (value && typeof value === 'object') {
    if (Array.isArray(value.references)) {
      const references = value.references.map(reference => reference.id || reference.raw).filter(Boolean).join(', ');
      return [references, value.raw && value.raw !== references ? `source: ${value.raw}` : ''].filter(Boolean).join(' · ');
    }
    if (value.id || value.raw) return [value.id, value.raw && value.raw !== value.id ? `source: ${value.raw}` : ''].filter(Boolean).join(' · ');
  }
  return JSON.stringify(value);
}

/** Build a safe, complete inspector view without interpreting provider codes. */
export function describeLinguisticAnnotation(annotation) {
  if (!annotation || typeof annotation !== 'object') throw new Error('Choose a linguistic annotation to describe.');
  const provenance = annotation.provenance && typeof annotation.provenance === 'object' ? annotation.provenance : {};
  const preferred = ['providerId', 'sourceId', 'version', 'adapterId'];
  const keys = [...preferred.filter(key => provenance[key] !== undefined),
    ...Object.keys(provenance).filter(key => !preferred.includes(key)).sort()];
  return Object.freeze({
    label: LABELS[annotation.kind] ?? annotation.kind,
    value: annotation.status === 'unavailable' ? 'Unavailable' : displayValue(annotation.value),
    scheme: annotation.scheme ?? 'unspecified scheme',
    status: annotation.status,
    language: annotation.language,
    provenance: Object.freeze(keys.map(key => Object.freeze({ key, value: typeof provenance[key] === 'string'
      ? provenance[key] : JSON.stringify(provenance[key]) }))),
  });
}
