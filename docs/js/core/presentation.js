export const DEFAULT_CANVAS_COLUMNS = 36;
export const MAX_CANVAS_COLUMNS = 4096;
export const MAX_CANVAS_ROW = 255;

/** Validate optional presentation data independently of the semantic model.
 * @param {object|undefined} input Saved canvas state; absent in older v1 backups.
 * @param {string[]} tokenIds Canonical identities in the current source unit.
 * @returns {{columns:number,words:object,collapsedGroupIds:string[]}} Detached grid coordinates and visibility state.
 */
export function normalizeAnalysisPresentation(input, tokenIds) {
  if (input === undefined) return { columns: DEFAULT_CANVAS_COLUMNS, words: {}, collapsedGroupIds: [], dependencyModes: {} };
  if (!input || !Number.isInteger(input.columns) || input.columns < 8 || input.columns > MAX_CANVAS_COLUMNS ||
    !input.words || typeof input.words !== 'object' || Array.isArray(input.words)) throw new Error('Invalid canvas presentation.');
  const collapsedGroupIds = input.collapsedGroupIds ?? [];
  if (!Array.isArray(collapsedGroupIds) || collapsedGroupIds.some(id => typeof id !== 'string' || !id.trim())
    || new Set(collapsedGroupIds).size !== collapsedGroupIds.length) throw new Error('Invalid collapsed group state.');
  const known = new Set(tokenIds);
  const dependencyModes = input.dependencyModes ?? {};
  if (!dependencyModes || typeof dependencyModes !== 'object' || Array.isArray(dependencyModes)
    || Object.entries(dependencyModes).some(([id, mode]) => !id.trim() || !['inline', 'indented'].includes(mode))) {
    throw new Error('Invalid dependency presentation mode.');
  }
  const words = Object.fromEntries(Object.entries(input.words).map(([id, point]) => {
    if (!known.has(id) || !point || !Number.isInteger(point.column) || !Number.isInteger(point.row) ||
      point.column < 0 || point.column >= input.columns || point.row < 0 || point.row > MAX_CANVAS_ROW) {
      throw new Error('Canvas positions must refer to known words and valid grid cells.');
    }
    return [id, { column: point.column, row: point.row }];
  }));
  return { columns: input.columns, words, collapsedGroupIds: [...collapsedGroupIds], dependencyModes: { ...dependencyModes } };
}
