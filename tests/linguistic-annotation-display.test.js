import { describeLinguisticAnnotation } from '../docs/js/core/linguistic-annotation-display.js';

test('annotation descriptions retain code, scheme, status, and complete provenance', () => {
  expect(describeLinguisticAnnotation({ kind: 'morphology', value: 'V-PAI-3S', scheme: 'fixture-codes', status: 'provided',
    provenance: { providerId: 'fixture', sourceId: 'text', version: '2', adapterId: 'records', license: 'CC BY 4.0' } })).toEqual({
    label: 'Morphology', value: 'V-PAI-3S', scheme: 'fixture-codes', status: 'provided', language: undefined,
    provenance: [
      { key: 'providerId', value: 'fixture' }, { key: 'sourceId', value: 'text' }, { key: 'version', value: '2' },
      { key: 'adapterId', value: 'records' }, { key: 'license', value: 'CC BY 4.0' },
    ],
  });
});

test('lexical-reference descriptions expose normalized and provider values without decoding them', () => {
  expect(describeLinguisticAnnotation({ kind: 'lexicalReference',
    value: { raw: 'c/m/6529', references: [{ id: 'H6529', raw: '6529' }] }, scheme: 'oshb-lemma', status: 'provided',
    provenance: { providerId: 'oshb' } })).toMatchObject({
    label: 'Lexical reference', value: 'H6529 · source: c/m/6529', scheme: 'oshb-lemma',
  });
});

test('unavailable coverage is explicit rather than rendered as a supplied value', () => {
  expect(describeLinguisticAnnotation({ kind: 'lemma', value: null, scheme: null, status: 'unavailable',
    provenance: { providerId: 'fixture' } })).toMatchObject({ value: 'Unavailable', status: 'unavailable', scheme: 'unspecified scheme' });
});
