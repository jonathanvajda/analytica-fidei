import { computeAnalysisCanvas, CANVAS_CELL_WIDTH as CELL, CANVAS_ROW_HEIGHT as ROW,
  CANVAS_WORD_HEIGHT as WORD_HEIGHT, SEMANTIC_DROP_SLOTS } from '../core/canvas-layout.js';
import { MAX_CANVAS_ROW } from '../core/presentation.js';
import { collectGrammaticalLandmarks, GRAMMATICAL_LANDMARK_TYPES } from '../core/grammatical-landmarks.js';
import { PARTICIPIAL_FUNCTIONS, SYNTACTIC_LINK_TYPES } from '../core/project.js';
import { createUiElement as el } from './dom.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const HEBREW_VOWELS = /[\u05B0-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7]/gu;
const HEBREW_CANTILLATION = /[\u0591-\u05AF]/gu;

function svgElement(tag, attributes = {}, children = []) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  element.append(...children);
  return element;
}

function positionElement(element, left, top, width) {
  Object.assign(element.style, { left: `${left}px`, top: `${top}px` });
  if (width !== undefined) element.style.width = `${width}px`;
  return element;
}

/** Browser-only renderer/controller. Geometry and collision rules live in the pure core.
 * @param {object} options Canvas elements and explicit editing callbacks.
 * @returns {{render:function(object):void,updateSelection:function(Set):void,setZoom:function(number):void,fitToView:function():number,focusWord:function(string):void,getWidths:function():object}}
 */
export function createAnalysisCanvasController({ root, viewport, sizer, onSelectWord, onInspectWord,
  onReuseWord,
  onMoveWord, onMoveWords, onMoveGroup, onToggleProposition, onToggleGroup, onRemoveProposition, onEditGroup, onRemoveGroup,
  onEditPropositionAnchor, onRemovePropositionAnchor,
  onOpenSlotMenu,
  onDetachConstituent, onEditDependency, onRemoveDependency, onEditNote, onRemoveNote,
  onFocusRelation, onRemoveRelationAnchor, onRemoveGroupAnchor, onSetGroupCollapsed,
  onEditParticipialAnalysis, onRemoveParticipialAnalysis, onEditSyntacticLink, onRemoveSyntacticLink }) {
  let model;
  let state;
  let zoom = 1;
  let drag = null;
  let groupDrag = null;
  let suppressClick = false;
  let widths = {};
  let landmarks = new Map();
  const measurer = document.createElement('canvas').getContext('2d');

  function measureTokenWidths(project) {
    // Match the rendered font; supply only measurements to the headless layout engine.
    measurer.font = '20px "Palatino Linotype", "Book Antiqua", "Times New Roman", serif';
    const canvas = computeAnalysisCanvas(project);
    const tokens = canvas.blocks.flatMap(block => block.tokens);
    return Object.fromEntries(tokens.map(token => [token.id, measurer.measureText(displayTokenText(token)).width + 26]));
  }

  function displayTokenText(token) {
    let value = token.text;
    if (state.showHebrewVowels === false) value = value.replace(HEBREW_VOWELS, '');
    if (state.showHebrewCantillation === false) value = value.replace(HEBREW_CANTILLATION, '');
    return value;
  }

  function applyZoom() {
    if (!model) return;
    const renderWidth = Math.max(model.width, viewport.clientWidth / zoom);
    root.style.width = `${renderWidth}px`;
    root.style.transform = `scale(${zoom})`;
    sizer.style.width = `${renderWidth * zoom}px`;
    sizer.style.height = `${model.height * zoom}px`;
  }

  function fitToView() {
    if (!model) return zoom;
    const horizontal = (viewport.clientWidth - 12) / model.width;
    const vertical = (viewport.clientHeight - 12) / model.height;
    zoom = Math.max(0.25, Math.min(1, horizontal, vertical));
    applyZoom();
    viewport.scrollTo({ left: 0, top: 0 });
    return zoom;
  }

  function renderWord(word, block) {
    const gloss = state.showGlosses ? model.unit.annotations.find(item => item.kind === 'gloss' && item.targetTokenId === word.id && item.status !== 'unavailable') : null;
    const visibleLandmark = item => item.type === 'finite-verb' ? state.landmarkFilters.finite
      : item.type === 'connective' ? state.landmarkFilters.connective : state.landmarkFilters.other;
    const wordLandmarks = state.showLandmarks ? (landmarks.get(word.id) ?? []).filter(visibleLandmark) : [];
    const landmarkNames = wordLandmarks.map(item => GRAMMATICAL_LANDMARK_TYPES.find(type => type.id === item.type)?.label).filter(Boolean);
    const proposition = block.kind === 'proposition' ? state.project.propositions.find(item => item.id === block.id) : null;
    const roles = (proposition?.constituentRoles ?? []).filter(assertion => state.project.constituents
      .find(item => item.id === assertion.constituentId)?.tokenIds.includes(word.id)).map(item => item.role);
    const anchored = (proposition?.anchors ?? []).some(item => item.tokenId === word.id);
    const button = el('button', { type: 'button', className: `token canvas-word${word.isRecovered ? ' recovered-word' : ''}${word.isVerseStart ? ' is-verse-start' : ''}${gloss ? ' has-gloss' : ''}${anchored ? ' is-proposition-anchor' : ''}${roles.length ? ' has-grammatical-function' : ''}${wordLandmarks.map(item => ` landmark-${item.type}`).join('')}`,
      lang: word.language, dir: 'auto', 'data-token-id': word.id, 'data-column': word.column, 'data-row': word.row,
      ...(word.isRecovered ? { 'data-recovered': 'true', 'data-constituent-id': word.constituentId } : {}),
      ...(roles.length ? { 'data-grammatical-functions': roles.join(' ') } : {}),
      'aria-pressed': state.selectedTokens.has(word.id),
      'aria-label': `${word.text} · ${block.kind === 'source' ? 'unassigned' : `proposition ${state.project.propositions.findIndex(item => item.id === block.id) + 1}`} · column ${word.column + 1}, row ${word.row + 1}${landmarkNames.length ? ` · ${landmarkNames.join(', ')}` : ''}`,
      title: 'Drag to place · Arrow keys to nudge · A/S/P/O selects anchor/subject/predicate/object · D attaches beneath the predicate · Alt+Left/Right joins an adjacent phrase · Double-click for details' });
    button.append(el('span', { className: 'word-surface', text: displayTokenText(word) }),
      ...(word.isRecovered ? [el('span', { className: 'implied-marker', text: 'implied' })] : []),
      ...(gloss ? [el('span', { className: 'word-gloss', text: gloss.value, lang: gloss.language, dir: 'auto' })] : []),
      ...wordLandmarks.map(item => {
        const type = GRAMMATICAL_LANDMARK_TYPES.find(candidate => candidate.id === item.type);
        return el('span', { className: `word-landmark ${item.source}`, text: type.symbol,
          title: `${type.label} · ${item.source}`, 'aria-hidden': 'true' });
      }));
    const x = model.gutter + word.column * CELL;
    const y = block.wordY + word.row * ROW;
    const elements = [positionElement(button, x, y, word.width * CELL - 4)];
    if (word.isVerseStart && word.reference?.verse) elements.push(positionElement(el('span', {
      className: 'verse-anchor', text: word.reference.verse, title: word.reference.display, 'aria-label': word.reference.display,
    }), x + 3, y + 2));
    return elements;
  }

  function renderBlock(block) {
    const focused = state.project.relations.find(item => item.id === state.focusedRelationId);
    const focusedPropositions = focused ? [focused.from, focused.to].flatMap(id =>
      state.project.groups.find(group => group.id === id)?.propositionIds ?? [id]) : [];
    const highlighted = state.argumentTrace?.propositionIds.includes(block.id)
      || focusedPropositions.includes(block.id);
    const wrapper = positionElement(el('div', { className: `canvas-block ${block.kind === 'proposition' ? 'proposition' : 'source-block'}${highlighted ? ' is-focused' : ''}`,
      'data-block-id': block.id }), 0, block.top);
    wrapper.style.height = `${block.bottom - block.top}px`;
    const heading = positionElement(el('div', { className: 'block-heading' }), model.gutter, block.headingY - block.top);
    if (block.kind === 'proposition') {
      const number = state.project.propositions.findIndex(item => item.id === block.id) + 1;
      const proposition = state.project.propositions[number - 1];
      const checkbox = el('input', { type: 'checkbox', 'aria-label': `Select proposition ${number}` });
      checkbox.checked = state.selectedPropositions.has(block.id);
      checkbox.addEventListener('change', () => onToggleProposition(block.id, checkbox.checked));
      const remove = el('button', { text: '×', className: 'quiet', 'aria-label': `Remove proposition ${number}` });
      remove.addEventListener('click', () => onRemoveProposition(block.id));
      const tokenText = ids => model.unit.tokens.filter(token => ids.includes(token.id)).map(token => token.text).join(' ');
      const roles = (proposition.constituentRoles ?? []).map(assertion => {
        const constituent = (state.project.constituents ?? []).find(item => item.id === assertion.constituentId);
        const name = constituent?.label || tokenText(constituent?.tokenIds ?? []) || 'constituent';
        const removeRole = el('button', { type: 'button', className: 'quiet', text: '×',
          'aria-label': `Remove ${assertion.realization} ${assertion.role} ${name}` });
        removeRole.addEventListener('click', () => onDetachConstituent(proposition.id, assertion.constituentId, assertion.role));
        return el('span', { className: `semantic-badge role ${assertion.realization}`,
          title: `${assertion.realization} ${assertion.role}` }, [
          el('span', { text: `${assertion.realization === 'implicit' ? '↶ ' : ''}${assertion.role}: ${name}` }), removeRole,
        ]);
      });
      const dependencies = (state.project.dependencies ?? []).filter(item => item.propositionId === proposition.id)
        .map(dependency => {
          const name = id => {
            const constituent = state.project.constituents.find(item => item.id === id);
            return constituent?.label || tokenText(constituent?.tokenIds ?? []) || 'constituent';
          };
          const edit = el('button', { type: 'button', className: 'quiet', text: 'Edit', 'aria-label': `Edit modifier ${name(dependency.modifierId)}` });
          edit.addEventListener('click', () => onEditDependency(dependency.id));
          const remove = el('button', { type: 'button', className: 'quiet', text: '×', 'aria-label': `Remove modifier ${name(dependency.modifierId)}` });
          remove.addEventListener('click', () => onRemoveDependency(dependency.id));
          const target = dependency.targetId ? ` → ${name(dependency.targetId)}` : '';
          return el('span', { className: 'semantic-badge dependency', title: 'Grammatical modifier dependency' }, [
            el('span', { text: `${dependency.function}: ${name(dependency.modifierId)}${target}` }), edit, remove,
          ]);
        });
      const participialAnalyses = (state.project.participialAnalyses ?? []).filter(item => item.propositionId === proposition.id)
        .map(analysis => {
          const constituent = state.project.constituents.find(item => item.id === analysis.constituentId);
          const name = constituent?.label || tokenText(constituent?.tokenIds ?? []) || 'constituent';
          const labels = analysis.candidateFunctionIds.map(id => PARTICIPIAL_FUNCTIONS.find(item => item.id === id)?.label ?? id);
          const edit = el('button', { type: 'button', className: 'quiet', text: 'Edit', 'aria-label': `Edit participial analysis ${name}` });
          edit.addEventListener('click', () => onEditParticipialAnalysis(analysis.id));
          const remove = el('button', { type: 'button', className: 'quiet', text: '×', 'aria-label': `Remove participial analysis ${name}` });
          remove.addEventListener('click', () => onRemoveParticipialAnalysis(analysis.id));
          return el('span', { className: `semantic-badge participial ${analysis.status}`, title: analysis.note || 'Participial function analysis' }, [
            el('span', { text: `participle · ${name}: ${labels.join(' / ')} · ${analysis.status}` }), edit, remove,
          ]);
        });
      const syntacticLinks = (state.project.syntacticLinks ?? []).filter(item => item.from === proposition.id)
        .map(link => {
          const type = SYNTACTIC_LINK_TYPES.find(item => item.id === link.type);
          const targetNumber = state.project.propositions.findIndex(item => item.id === link.to) + 1;
          const edit = el('button', { type: 'button', className: 'quiet', text: 'Edit',
            'aria-label': `Edit ${type?.label ?? link.type} grammatical link to proposition ${targetNumber}` });
          edit.addEventListener('click', () => onEditSyntacticLink(link.id));
          const removeLink = el('button', { type: 'button', className: 'quiet', text: '×',
            'aria-label': `Remove ${type?.label ?? link.type} grammatical link to proposition ${targetNumber}` });
          removeLink.addEventListener('click', () => onRemoveSyntacticLink(link.id));
          const symbol = link.type === 'coordination' ? '↔' : '→';
          return el('span', { className: `semantic-badge syntactic-link ${link.type}`,
            title: type?.description ?? 'Grammatical construction link' }, [
            el('span', { text: `grammar · ${type?.label ?? link.type} ${symbol} P${targetNumber}` }), edit, removeLink,
          ]);
        });
      const anchors = (proposition.anchors ?? []).map(anchor => {
        const word = model.unit.tokens.find(token => token.id === anchor.tokenId)?.text ?? 'source cue';
        const editAnchor = el('button', { type: 'button', className: 'quiet', text: 'Edit',
          'aria-label': `Edit connective anchor ${word}` });
        editAnchor.addEventListener('click', () => onEditPropositionAnchor(proposition.id, anchor.tokenId));
        const removeAnchor = el('button', { type: 'button', className: 'quiet', text: '×',
          'aria-label': `Remove connective anchor ${word}` });
        removeAnchor.addEventListener('click', () => onRemovePropositionAnchor(proposition.id, anchor.tokenId));
        return el('span', { className: 'semantic-badge connective', title: 'Connective proposition anchor' },
          [el('span', { text: `◇ ${word}${anchor.function ? ` · ${anchor.function}` : ' · function unresolved'}` }), editAnchor, removeAnchor]);
      });
      const notes = (state.project.notes ?? []).filter(note => note.targetType === 'proposition' && note.targetId === proposition.id)
        .map(note => {
          const editNote = el('button', { type: 'button', className: 'quiet', text: 'Edit', 'aria-label': 'Edit proposition note' });
          editNote.addEventListener('click', () => onEditNote(note.id));
          const removeNote = el('button', { type: 'button', className: 'quiet', text: '×', 'aria-label': 'Remove proposition note' });
          removeNote.addEventListener('click', () => onRemoveNote(note.id));
          return el('span', { className: 'semantic-badge note', title: note.text },
            [el('span', { text: `Note · ${note.category ?? 'general'}: ${note.text}` }), editNote, removeNote]);
        });
      heading.append(el('label', {}, [checkbox, el('span', { text: `P${number}` })]), ...roles, ...dependencies,
        ...participialAnalyses, ...syntacticLinks, ...anchors, ...notes, remove);
    } else heading.append(el('span', { className: 'source-heading', text: 'Source' }));
    wrapper.append(heading);
    if (block.kind === 'proposition') {
      const inline = (state.project.dependencies ?? []).filter(item => item.propositionId === block.id
        && model.presentation.dependencyModes[item.id] === 'inline');
      const remaining = new Set(inline.map(item => item.id));
      while (remaining.size) {
        const firstId = remaining.values().next().value;
        const unitIds = new Set();
        const pending = [inline.find(item => item.id === firstId)];
        remaining.delete(firstId);
        while (pending.length) {
          const dependency = pending.pop();
          unitIds.add(dependency.modifierId); unitIds.add(dependency.targetId);
          for (const candidate of inline.filter(item => remaining.has(item.id)
            && [item.modifierId, item.targetId].some(id => unitIds.has(id)))) {
            remaining.delete(candidate.id); pending.push(candidate);
          }
        }
        const tokenIds = new Set([...unitIds].flatMap(id => state.project.constituents.find(item => item.id === id)?.tokenIds ?? []));
        const words = block.words.filter(item => tokenIds.has(item.id));
        if (words.length && new Set(words.map(item => item.row)).size === 1) {
          const left = Math.min(...words.map(item => item.column));
          const right = Math.max(...words.map(item => item.column + item.width));
          wrapper.append(positionElement(el('div', { className: 'phrase-bubble', 'aria-hidden': 'true' }),
            model.gutter + left * CELL - 4, block.wordY - block.top + words[0].row * ROW - 4, (right - left) * CELL + 4));
        }
      }
      const representativeWord = constituentId => {
        const constituent = state.project.constituents.find(item => item.id === constituentId);
        const explicit = block.words.find(word => constituent?.tokenIds.includes(word.id));
        return explicit ?? block.words.find(word => word.isRecovered && word.constituentId === constituentId);
      };
      const indentedDependencies = (state.project.dependencies ?? []).filter(item => item.propositionId === block.id
        && item.targetId && model.presentation.dependencyModes[item.id] !== 'inline');
      const branches = indentedDependencies.map(dependency => {
        const governor = representativeWord(dependency.targetId);
        const dependent = representativeWord(dependency.modifierId);
        if (!governor || !dependent) return null;
        const governorX = model.gutter + governor.column * CELL + 8;
        const governorY = block.wordY - block.top + governor.row * ROW + WORD_HEIGHT;
        const dependentX = model.gutter + dependent.column * CELL - 5;
        const dependentY = block.wordY - block.top + dependent.row * ROW + WORD_HEIGHT / 2;
        return svgElement('path', { class: 'dependency-branch', 'data-dependency-id': dependency.id,
          d: `M ${governorX} ${governorY} V ${dependentY} H ${dependentX}` });
      }).filter(Boolean);
      const inlineDependencies = (state.project.dependencies ?? []).filter(item => item.propositionId === block.id
        && item.targetId && model.presentation.dependencyModes[item.id] === 'inline');
      const inlineArrowId = `inline-dependency-arrow-${String(block.id).replace(/[^a-zA-Z0-9_-]/g, '-')}`;
      const inlineBranches = inlineDependencies.map(dependency => {
        const governor = representativeWord(dependency.targetId);
        const dependent = representativeWord(dependency.modifierId);
        if (!governor || !dependent || governor.row !== dependent.row) return null;
        const governorX = model.gutter + (governor.column + governor.width / 2) * CELL;
        const dependentX = model.gutter + (dependent.column + dependent.width / 2) * CELL;
        const lineY = block.wordY - block.top + governor.row * ROW + WORD_HEIGHT + 4;
        return svgElement('path', { class: 'inline-dependency-branch', 'data-dependency-id': dependency.id,
          'marker-end': `url(#${inlineArrowId})`, d: `M ${governorX} ${lineY} H ${dependentX}` });
      }).filter(Boolean);
      if (branches.length || inlineBranches.length) {
        const definitions = inlineBranches.length ? [svgElement('defs', {}, [svgElement('marker', {
          id: inlineArrowId, viewBox: '0 0 8 8', refX: 7, refY: 4, markerWidth: 5, markerHeight: 5, orient: 'auto-start-reverse',
        }, [svgElement('path', { d: 'M 0 0 L 8 4 L 0 8 z', class: 'inline-dependency-arrow' })])])] : [];
        wrapper.append(svgElement('svg', { class: 'dependency-tree', width: model.width,
          height: block.bottom - block.top, 'aria-hidden': true }, [...definitions, ...branches, ...inlineBranches]));
      }
    }
    if (block.kind === 'proposition' && !block.collapsedGroupId) {
      const zones = SEMANTIC_DROP_SLOTS.filter(slot => slot.column < model.presentation.columns).map(slot => {
        const width = Math.min(slot.width, model.presentation.columns - slot.column);
        const zone = el(slot.role ? 'button' : 'div', { className: `semantic-drop-zone ${slot.kind}`,
          'data-semantic-kind': slot.kind, ...(slot.role ? { 'data-semantic-role': slot.role } : {}),
          text: slot.label, ...(slot.role ? { type: 'button',
            'aria-label': `${slot.label} slot for proposition ${state.project.propositions.findIndex(item => item.id === block.id) + 1}; open implied element menu`,
            title: `Click or right-click to add an implied ${slot.label.toLowerCase()}` } : { 'aria-hidden': 'true' }) });
        if (slot.role) {
          zone.addEventListener('click', () => onOpenSlotMenu(block.id, slot.role));
          zone.addEventListener('contextmenu', event => { event.preventDefault(); event.stopPropagation(); onOpenSlotMenu(block.id, slot.role); });
          zone.addEventListener('keydown', event => {
            if ((event.shiftKey && event.key === 'F10') || event.key === 'ContextMenu') {
              event.preventDefault(); onOpenSlotMenu(block.id, slot.role);
            }
          });
        }
        return positionElement(zone, model.gutter + slot.column * CELL,
          block.wordY - block.top - 20, width * CELL - 4);
      });
      wrapper.append(...zones);
    }
    return [wrapper, ...block.words.flatMap(word => renderWord(word, block))];
  }

  function renderGroupLabels() {
    return model.groups.filter(group => !group.hidden).map(group => {
      const number = state.project.groups.findIndex(item => item.id === group.id) + 1;
      const select = el('input', { type: 'checkbox', 'aria-label': `Select group ${number}` });
      select.checked = state.selectedGroups.has(group.id);
      select.addEventListener('change', () => onToggleGroup(group.id, select.checked));
      const edit = el('button', { text: 'Edit', 'aria-label': `Edit group ${group.label || 'Discourse group'}` });
      edit.addEventListener('click', () => onEditGroup(group.id));
      const collapse = el('button', { text: group.collapsed ? 'Expand' : 'Collapse',
        'aria-label': `${group.collapsed ? 'Expand' : 'Collapse'} group ${group.label || number}`,
        'aria-expanded': String(!group.collapsed) });
      collapse.addEventListener('click', () => onSetGroupCollapsed(group.id, !group.collapsed));
      const remove = el('button', { text: '×', 'aria-label': `Ungroup ${group.label || 'propositions'}` });
      remove.addEventListener('click', () => onRemoveGroup(group.id));
      const move = el('button', { type: 'button', className: 'group-move-handle', text: 'Move',
        'data-group-id': group.id, 'aria-label': `Move group ${group.label || number}`,
        title: 'Drag to move the whole group · Arrow keys move one cell · Shift moves four cells' });
      const anchors = (group.anchors ?? []).map(anchor => {
        const word = model.unit.tokens.find(token => token.id === anchor.tokenId)?.text ?? 'source cue';
        const removeAnchor = el('button', { type: 'button', className: 'quiet', text: '×',
          'aria-label': `Remove group connective anchor ${word}` });
        removeAnchor.addEventListener('click', () => onRemoveGroupAnchor(group.id, anchor.tokenId));
        return el('span', { className: 'semantic-badge connective' }, [
          el('span', { text: `◇ ${word}${anchor.function ? ` · ${anchor.function}` : ''}` }), removeAnchor,
        ]);
      });
      return positionElement(el('div', { className: 'group-badge', title: group.label || 'Discourse group' },
        [el('label', {}, [select, el('span', { text: `G${number}: ${group.label || 'Discourse group'}${group.collapsed ? ` · ${group.propositionIds.length} propositions hidden` : ''}` })]),
          ...anchors, move, collapse, edit, remove]), model.gutter, group.top - 12);
    });
  }

  function renderGroupBrackets() {
    return svgElement('svg', { class: 'canvas-brackets', width: model.width, height: model.height, 'aria-hidden': true },
      model.groups.filter(group => !group.hidden).map(group => svgElement('path', { class: 'bracket', 'data-group-id': group.id,
        d: `M ${model.gutter - 52} ${group.top} H ${group.x + 8} Q ${group.x} ${group.top} ${group.x} ${group.top + 8} V ${group.bottom - 8} Q ${group.x} ${group.bottom} ${group.x + 8} ${group.bottom} H ${model.gutter - 52}` })));
  }

  function renderRelations() {
    const number = id => {
      const propositionIndex = state.project.propositions.findIndex(item => item.id === id);
      if (propositionIndex >= 0) return `P${propositionIndex + 1}`;
      return `G${state.project.groups.findIndex(item => item.id === id) + 1}`;
    };
    const chips = model.blocks.filter(block => !block.hidden && block.relations.length).map(block => positionElement(el('div', { className: 'relation-chips' },
      block.relations.map(relation => {
        const traced = state.argumentTrace?.relationIds.includes(relation.id);
        const button = el('button', { className: `relation-chip${traced ? ' is-traced' : ''}`, text: `${relation.label} → ${number(relation.to)}`,
          'aria-label': `${number(relation.from)} → ${number(relation.to)} · ${relation.label}`, 'aria-pressed': state.focusedRelationId === relation.id });
        button.addEventListener('click', () => onFocusRelation(relation.id));
        const anchors = (relation.anchors ?? []).map(anchor => {
          const word = model.unit.tokens.find(token => token.id === anchor.tokenId)?.text ?? 'source cue';
          const remove = el('button', { type: 'button', className: 'quiet', text: '×',
            'aria-label': `Remove relationship connective anchor ${word}` });
          remove.addEventListener('click', () => onRemoveRelationAnchor(relation.id, anchor.tokenId));
          return el('span', { className: 'semantic-badge connective relation-anchor' }, [
            el('span', { text: `◇ ${word}${anchor.function ? ` · ${anchor.function}` : ''}` }), remove,
          ]);
        });
        const notes = (state.project.notes ?? []).filter(note => note.targetType === 'relation' && note.targetId === relation.id)
          .map(note => {
            const edit = el('button', { type: 'button', className: 'quiet', text: 'Edit', 'aria-label': 'Edit relationship note' });
            edit.addEventListener('click', () => onEditNote(note.id));
            const remove = el('button', { type: 'button', className: 'quiet', text: '×', 'aria-label': 'Remove relationship note' });
            remove.addEventListener('click', () => onRemoveNote(note.id));
            return el('span', { className: 'semantic-badge note relation-note', title: note.text }, [
              el('span', { text: `Note · ${note.category ?? 'general'}: ${note.text}` }), edit, remove,
            ]);
          });
        return el('span', { className: 'relation-item' }, [button, ...anchors, ...notes]);
      })), model.gutter, block.headingY + 24));
    const relation = state.project.relations.find(item => item.id === state.focusedRelationId);
    if (!relation) return chips;
    const visibleRelations = state.argumentTrace
      ? state.project.relations.filter(item => state.argumentTrace.relationIds.includes(item.id)) : [relation];
    const x = model.gutter - 16;
    const svg = svgElement('svg', { class: 'canvas-connectors', width: model.width, height: model.height, 'aria-hidden': true }, [
      svgElement('defs', {}, [svgElement('marker', { id: 'relation-arrow', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' },
        [svgElement('path', { d: 'M 0 0 L 10 5 L 0 10 z', fill: '#b37b2b' })])]),
      ...visibleRelations.map((item, index) => {
        const endpointY = id => {
          const group = model.groups.find(candidate => candidate.id === id);
          return group ? (group.top + group.bottom) / 2 : model.blocks.find(block => block.id === id).wordY + 18;
        };
        const lane = Math.max(8, model.gutter - 42 - index * 10);
        return svgElement('path', { class: 'relation-edge', 'data-relation-id': item.id, 'marker-end': 'url(#relation-arrow)',
          d: `M ${x} ${endpointY(item.from)} H ${lane} V ${endpointY(item.to)} H ${x}` });
      }),
    ]);
    return [svg, ...chips];
  }

  function render(nextState) {
    state = nextState;
    landmarks = collectGrammaticalLandmarks(state.project);
    widths = measureTokenWidths(state.project);
    model = computeAnalysisCanvas(state.project, { tokenWidths: widths });
    root.style.height = `${model.height}px`;
    root.replaceChildren(renderGroupBrackets(), ...model.blocks.filter(block => !block.hidden).flatMap(renderBlock), ...renderGroupLabels(), ...renderRelations());
    applyZoom();
  }

  function locateWord(id) {
    const block = model.blocks.find(item => item.words.some(word => word.id === id));
    return { block, word: block?.words.find(word => word.id === id) };
  }

  function focusWord(id) {
    [...root.querySelectorAll('.canvas-word')].find(button => button.dataset.tokenId === id)?.focus({ preventScroll: true });
  }

  root.addEventListener('click', event => {
    if (suppressClick) { suppressClick = false; return; }
    const button = event.target.closest('.canvas-word');
    if (button) button.dataset.recovered === 'true'
      ? onReuseWord(button.dataset.tokenId, true) : onSelectWord(button.dataset.tokenId,
        { range: event.shiftKey, multi: event.ctrlKey || event.metaKey });
  });
  root.addEventListener('dblclick', event => {
    const button = event.target.closest('.canvas-word');
    if (button) button.dataset.recovered === 'true' ? onReuseWord(button.dataset.tokenId, true) : onInspectWord(button.dataset.tokenId);
  });
  root.addEventListener('contextmenu', event => {
    const zone = event.target.closest('.semantic-drop-zone[data-semantic-role]');
    if (zone) {
      event.preventDefault();
      onOpenSlotMenu(zone.closest('.canvas-block').dataset.blockId, zone.dataset.semanticRole);
      return;
    }
    const button = event.target.closest('.canvas-word');
    if (button) { event.preventDefault(); onReuseWord(button.dataset.tokenId, button.dataset.recovered === 'true',
      { x: event.clientX, y: event.clientY, context: true }); }
  });
  root.addEventListener('keydown', event => {
    const deltas = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const groupHandle = event.target.closest('.group-move-handle');
    if (groupHandle && deltas[event.key]) {
      event.preventDefault();
      const [dx, dy] = deltas[event.key];
      const step = event.shiftKey ? 4 : 1;
      onMoveGroup(groupHandle.dataset.groupId, dx * step, dy * step);
      return;
    }
    const button = event.target.closest('.canvas-word');
    if (button && ((event.shiftKey && event.key === 'F10') || event.key === 'ContextMenu')) {
      const bounds = button.getBoundingClientRect();
      event.preventDefault(); onReuseWord(button.dataset.tokenId, button.dataset.recovered === 'true',
        { x: bounds.left + 12, y: bounds.bottom + 4, context: true }); return;
    }
    if (button && (event.altKey || ['a', 's', 'p', 'o', 'd'].includes(event.key.toLowerCase()))) {
      const { block, word } = locateWord(button.dataset.tokenId);
      if (block.kind !== 'proposition') return;
      const key = event.key.toLowerCase();
      const role = ({ s: 'subject', p: 'predicate', o: 'object' })[key];
      const slot = key === 'a' ? SEMANTIC_DROP_SLOTS.find(item => item.kind === 'anchor')
        : role ? SEMANTIC_DROP_SLOTS.find(item => item.role === role) : null;
      if (slot) {
        event.preventDefault();
        onMoveWord(word.id, slot.column, 0, { kind: 'proposition', id: block.id,
          semantic: slot.kind === 'anchor' ? { kind: 'anchor' } : { kind: 'role', role: slot.role } });
        return;
      }
      if (key === 'd' || event.key === 'ArrowDown') {
        const proposition = state.project.propositions.find(item => item.id === block.id);
        const predicate = (proposition.constituentRoles ?? []).find(item => item.role === 'predicate');
        const governorId = state.project.constituents.find(item => item.id === predicate?.constituentId)?.tokenIds[0];
        const governor = block.words.find(item => item.id === governorId);
        if (governor && governor.id !== word.id) {
          const siblingRows = (state.project.dependencies ?? []).filter(item => item.propositionId === block.id
            && item.targetId === predicate.constituentId && model.presentation.dependencyModes[item.id] !== 'inline')
            .flatMap(item => state.project.constituents.find(unit => unit.id === item.modifierId)?.tokenIds ?? [])
            .map(id => block.words.find(candidate => candidate.id === id)?.row).filter(Number.isInteger);
          const siblingRow = Math.max(governor.row + 1, ...siblingRows.map(row => row + 1));
          event.preventDefault();
          onMoveWord(word.id, Math.min(model.presentation.columns - word.width, governor.column + 1), siblingRow,
            { kind: 'proposition', id: block.id,
              semantic: { kind: 'dependency', governorTokenId: governor.id, function: 'general', mode: 'indented' } });
        }
        return;
      }
      if (['ArrowLeft', 'ArrowRight'].includes(event.key)) {
        const index = block.words.findIndex(item => item.id === word.id);
        const governor = block.words[index + (event.key === 'ArrowLeft' ? -1 : 1)];
        if (governor) {
          event.preventDefault();
          const before = event.key === 'ArrowLeft';
          onMoveWord(word.id, before ? Math.min(model.presentation.columns - word.width, governor.column + governor.width)
            : Math.max(0, governor.column - word.width), governor.row,
            { kind: 'proposition', id: block.id,
              semantic: { kind: 'dependency', governorTokenId: governor.id, function: 'general', mode: 'inline' } });
        }
        return;
      }
    }
    if (!button || !deltas[event.key]) return;
    event.preventDefault();
    const { word } = locateWord(button.dataset.tokenId);
    const [dx, dy] = deltas[event.key];
    const step = event.shiftKey ? 4 : 1;
    onMoveWord(word.id, Math.max(0, word.column + dx * step), Math.max(0, Math.min(MAX_CANVAS_ROW, word.row + dy * step)));
  });

  root.addEventListener('pointerdown', event => {
    const groupHandle = event.target.closest('.group-move-handle');
    if (groupHandle && event.button === 0) {
      groupDrag = { handle: groupHandle, groupId: groupHandle.dataset.groupId, pointerId: event.pointerId,
        startX: event.clientX, startY: event.clientY, columnDelta: 0, rowDelta: 0, active: false };
      groupHandle.setPointerCapture(event.pointerId);
      return;
    }
    const button = event.target.closest('.canvas-word');
    if (!button || event.button !== 0) return;
    const rect = button.getBoundingClientRect();
    const { block, word } = locateWord(button.dataset.tokenId);
    const selectedBlockWords = state.selectedTokens.has(word.id)
      ? block.words.filter(item => state.selectedTokens.has(item.id)).map(item => item.id) : [];
    drag = { button, block, word, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
      grabX: (event.clientX - rect.left) / zoom, grabY: (event.clientY - rect.top) / zoom,
      // A constituent is an analysis assertion, not an implicit drag selection. Moving
      // a phrase requires explicit multi-selection so stale/composite units never hide
      // one of their words as a possible governor after a dependency is removed.
      phraseTokenIds: selectedBlockWords.length > 1 ? selectedBlockWords : [word.id],
      blockSelection: selectedBlockWords.length > 1, active: false };
    button.setPointerCapture(event.pointerId);
  });

  root.addEventListener('pointermove', event => {
    if (groupDrag?.pointerId === event.pointerId) {
      if (!groupDrag.active && Math.hypot(event.clientX - groupDrag.startX, event.clientY - groupDrag.startY) < 5) return;
      event.preventDefault();
      if (!groupDrag.active) {
        groupDrag.active = true;
        groupDrag.ghost = groupDrag.handle.closest('.group-badge').cloneNode(true);
        groupDrag.ghost.classList.add('group-drag-ghost');
        groupDrag.ghost.setAttribute('aria-hidden', 'true');
        document.body.append(groupDrag.ghost);
        groupDrag.handle.classList.add('is-dragging');
      }
      groupDrag.columnDelta = Math.round((event.clientX - groupDrag.startX) / zoom / CELL);
      groupDrag.rowDelta = Math.round((event.clientY - groupDrag.startY) / zoom / ROW);
      Object.assign(groupDrag.ghost.style, { left: `${event.clientX + 12}px`, top: `${event.clientY + 12}px` });
      groupDrag.ghost.dataset.delta = `${groupDrag.columnDelta},${groupDrag.rowDelta}`;
      return;
    }
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (!drag.active && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 5) return;
    event.preventDefault();
    if (!drag.active) {
      drag.active = true;
      drag.ghost = drag.button.cloneNode(true);
      drag.ghost.classList.add('drag-ghost');
      drag.ghost.setAttribute('aria-hidden', 'true');
      Object.assign(drag.ghost.style, { width: `${(drag.word.width * CELL - 4) * zoom}px`, height: `${WORD_HEIGHT * zoom}px`, fontSize: `${20 * zoom}px` });
      document.body.append(drag.ghost);
      drag.button.classList.add('is-dragging');
      for (const tokenId of drag.phraseTokenIds) root.querySelector(`.canvas-word[data-token-id="${CSS.escape(tokenId)}"]`)
        ?.classList.add('is-phrase-drag-member');
      drag.preview = el('div', { className: 'grid-preview' });
      root.append(drag.preview);
    }
    const bounds = viewport.getBoundingClientRect();
    if (event.clientX > bounds.right - 24) viewport.scrollLeft += 16;
    if (event.clientX < bounds.left + 24) viewport.scrollLeft -= 16;
    if (event.clientY > bounds.bottom - 24) viewport.scrollTop += 16;
    if (event.clientY < bounds.top + 24) viewport.scrollTop -= 16;
    const rect = root.getBoundingClientRect();
    const localY = (event.clientY - rect.top) / zoom;
    const hovered = model.blocks.find(block => !block.hidden && localY >= block.top && localY < block.bottom);
    // Every block owns its vertical band. Proposition-to-proposition movement must
    // not remain clamped to the originating proposition merely because both bands
    // have the same kind.
    const targetBlock = hovered ?? drag.block;
    if (drag.targetBlock?.id !== targetBlock.id) {
      root.querySelector('.canvas-block.is-drop-target')?.classList.remove('is-drop-target');
      if (targetBlock.id !== drag.block.id) {
        root.querySelector(`.canvas-block[data-block-id="${CSS.escape(targetBlock.id)}"]`)?.classList.add('is-drop-target');
      }
    }
    drag.targetBlock = targetBlock;
    drag.column = Math.max(0, Math.min(model.presentation.columns - drag.word.width,
      Math.round(((event.clientX - rect.left) / zoom - drag.grabX - model.gutter) / CELL)));
    drag.row = Math.max(0, Math.min(MAX_CANVAS_ROW, Math.round((localY - drag.grabY - targetBlock.wordY) / ROW)));
    root.querySelectorAll('.is-semantic-target').forEach(element => element.classList.remove('is-semantic-target'));
    root.querySelectorAll('.is-phrase-drag-member').forEach(element => element.classList.remove('is-phrase-drag-member'));
    drag.semanticTarget = null;
    drag.semanticLabel?.remove(); drag.semanticLabel = null;
    if (!drag.blockSelection && targetBlock.kind === 'proposition') {
      const slot = drag.row === 0 && SEMANTIC_DROP_SLOTS.find(item => drag.column >= item.column
        && drag.column < item.column + item.width && item.column < model.presentation.columns);
      const movingLeft = event.clientX - drag.grabX * zoom;
      const movingTop = event.clientY - drag.grabY * zoom;
      const movingRight = movingLeft + drag.word.width * CELL * zoom;
      const movingBottom = movingTop + WORD_HEIGHT * zoom;
      const dependencyTargetFor = word => state.project.constituents.find(item => item.tokenIds.length === 1
        && item.tokenIds[0] === word.id)?.id;
      const governors = targetBlock.words.filter(word => word.id !== drag.word.id && !drag.phraseTokenIds.includes(word.id))
        .map(word => ({ word, bounds: root.querySelector(`.canvas-word[data-token-id="${CSS.escape(word.id)}"]`)?.getBoundingClientRect() }))
        .map(item => ({ ...item,
          distance: item.bounds ? Math.hypot(movingLeft - item.bounds.left, movingTop - item.bounds.top) : Number.POSITIVE_INFINITY,
          direct: Boolean(item.bounds && movingLeft >= item.bounds.left - 8 && movingLeft <= item.bounds.right + 8
            && movingTop >= item.bounds.top - 8 && movingTop <= item.bounds.bottom + 8),
          adjacent: Boolean(item.bounds && movingBottom >= item.bounds.top && movingTop <= item.bounds.bottom
            && (Math.abs(movingLeft - item.bounds.right) <= 14 || Math.abs(movingRight - item.bounds.left) <= 14)),
          rowAligned: Boolean(item.bounds && Math.max(0,
            Math.min(movingBottom, item.bounds.bottom) - Math.max(movingTop, item.bounds.top))
            >= Math.min(WORD_HEIGHT * zoom, item.bounds.height) * 0.5),
          sameRow: drag.row === item.word.row,
          branch: (() => {
            const targetId = dependencyTargetFor(item.word);
            const siblingCount = targetId ? (state.project.dependencies ?? []).filter(dependency => dependency.propositionId === targetBlock.id
              && dependency.targetId === targetId && model.presentation.dependencyModes[dependency.id] !== 'inline').length : 0;
            return drag.column >= item.word.column && drag.column <= item.word.column + 2
              && drag.row > item.word.row && drag.row <= item.word.row + siblingCount + 1;
          })(),
          beneath: drag.row === item.word.row + 1 && drag.column >= item.word.column - 1
            && drag.column <= item.word.column + item.word.width + 2 }))
        .filter(item => item.direct || item.adjacent || item.branch || item.beneath || (!slot && item.distance <= 52))
        .sort((a, b) => Number(b.direct) - Number(a.direct) || Number(b.adjacent) - Number(a.adjacent)
          || Number(b.branch) - Number(a.branch) || a.distance - b.distance);
      // A clearly occupied labeled slot wins over loose/beneath proximity. Only a direct
      // hit on another word overrides the slot and proposes a word-level dependency.
      const governorCandidate = slot && !governors[0]?.direct && !governors[0]?.adjacent ? null : governors[0];
      const governor = governorCandidate?.word;
      // Horizontal phrase joining requires substantial vertical overlap. Merely
      // touching a word's lower edge is an indented attachment gesture.
      const inline = Boolean(governorCandidate?.rowAligned
        && (governorCandidate.direct || governorCandidate.adjacent || governorCandidate.sameRow));
      if (governor) {
        drag.semanticTarget = { kind: 'dependency', governorTokenId: governor.id, function: 'general',
          mode: inline ? 'inline' : 'indented' };
        // Use passage order even when the dragged word is entering from Source and
        // is not yet present in targetBlock.tokens. Preview and committed order must agree.
        const sourceIndex = model.unit.tokens.findIndex(item => item.id === (drag.word.sourceTokenId ?? drag.word.id));
        const governorIndex = model.unit.tokens.findIndex(item => item.id === (governor.sourceTokenId ?? governor.id));
        drag.column = inline ? (sourceIndex > governorIndex
          ? Math.min(model.presentation.columns - drag.word.width, governor.column + governor.width)
          : Math.max(0, governor.column - drag.word.width))
          : Math.min(model.presentation.columns - drag.word.width, governor.column + 1);
        const governorId = dependencyTargetFor(governor);
        const siblingRows = governorId ? (state.project.dependencies ?? []).filter(item => item.propositionId === targetBlock.id
          && item.targetId === governorId && model.presentation.dependencyModes[item.id] !== 'inline')
          .flatMap(item => state.project.constituents.find(unit => unit.id === item.modifierId)?.tokenIds ?? [])
          .map(id => targetBlock.words.find(word => word.id === id)?.row).filter(Number.isInteger) : [];
        drag.row = inline ? governor.row : Math.max(governor.row + 1, ...(siblingRows.map(row => row + 1)));
        root.querySelector(`.canvas-word[data-token-id="${CSS.escape(governor.id)}"]`)?.classList.add('is-semantic-target');
      } else if (slot) {
        drag.semanticTarget = slot.kind === 'anchor' ? { kind: 'anchor' } : { kind: 'role', role: slot.role };
        const occupants = targetBlock.words.filter(word => word.id !== drag.word.id && word.row === 0
          && word.column >= slot.column && word.column < slot.column + slot.width);
        drag.column = occupants.length
          ? Math.min(model.presentation.columns - drag.word.width, Math.max(...occupants.map(word => word.column + word.width)))
          : slot.column;
        root.querySelector(`.canvas-block[data-block-id="${CSS.escape(targetBlock.id)}"] .semantic-drop-zone[data-semantic-kind="${slot.kind}"]${slot.role ? `[data-semantic-role="${slot.role}"]` : ''}`)
          ?.classList.add('is-semantic-target');
      }
      if (drag.semanticTarget) {
        const label = drag.semanticTarget.kind === 'anchor' ? 'Anchor proposition cue'
          : drag.semanticTarget.kind === 'role' ? `Assign ${drag.semanticTarget.role}`
            : drag.semanticTarget.mode === 'inline'
              ? `${targetBlock.words.find(word => word.id === drag.semanticTarget.governorTokenId)?.text} governs ${drag.word.text}`
              : `Attach ${drag.word.text} beneath ${targetBlock.words.find(word => word.id === drag.semanticTarget.governorTokenId)?.text}`;
        drag.semanticLabel = positionElement(el('div', { className: 'semantic-snap-preview', text: label }),
          model.gutter + drag.column * CELL, targetBlock.wordY + drag.row * ROW - 22);
        root.append(drag.semanticLabel);
      }
    }
    positionElement(drag.preview, model.gutter + drag.column * CELL, targetBlock.wordY + drag.row * ROW, drag.word.width * CELL - 4);
    drag.preview.style.height = `${WORD_HEIGHT}px`;
    Object.assign(drag.ghost.style, { left: `${event.clientX - drag.grabX * zoom}px`, top: `${event.clientY - drag.grabY * zoom}px` });
  });

  function finishDrag(commit) {
    if (!drag) return;
    const previous = drag;
    drag = null;
    root.querySelector('.canvas-block.is-drop-target')?.classList.remove('is-drop-target');
    root.querySelectorAll('.is-semantic-target').forEach(element => element.classList.remove('is-semantic-target'));
    previous.ghost?.remove(); previous.preview?.remove(); previous.semanticLabel?.remove(); previous.button.classList.remove('is-dragging');
    if (previous.button.hasPointerCapture(previous.pointerId)) previous.button.releasePointerCapture(previous.pointerId);
    if (!previous.active) return;
    suppressClick = true;
    // Clear suppression after the pointer-generated click, including cancellation paths.
    setTimeout(() => { suppressClick = false; }, 0);
    if (commit && previous.blockSelection) onMoveWords(previous.phraseTokenIds,
      previous.column - previous.word.column, previous.row - previous.word.row);
    else if (commit) onMoveWord(previous.word.id, previous.column, previous.row,
      previous.targetBlock ? { kind: previous.targetBlock.kind, id: previous.targetBlock.id,
        ...(previous.semanticTarget ? { semantic: previous.semanticTarget } : {}) } : null);
  }
  function finishGroupDrag(commit) {
    if (!groupDrag) return;
    const previous = groupDrag;
    groupDrag = null;
    previous.ghost?.remove(); previous.handle.classList.remove('is-dragging');
    if (previous.handle.hasPointerCapture(previous.pointerId)) previous.handle.releasePointerCapture(previous.pointerId);
    if (commit && previous.active && (previous.columnDelta || previous.rowDelta)) {
      onMoveGroup(previous.groupId, previous.columnDelta, previous.rowDelta);
    }
  }
  root.addEventListener('pointerup', () => { finishGroupDrag(true); finishDrag(true); });
  root.addEventListener('pointercancel', () => { finishGroupDrag(false); finishDrag(false); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') { finishGroupDrag(false); finishDrag(false); } });
  new ResizeObserver(() => applyZoom()).observe(viewport);

  return { render, focusWord, getWidths: () => widths,
    updateSelection(selectedTokens) {
      state = { ...state, selectedTokens };
      for (const button of root.querySelectorAll('.canvas-word')) button.setAttribute('aria-pressed', String(selectedTokens.has(button.dataset.tokenId)));
    },
    setZoom(value) { zoom = value; applyZoom(); }, fitToView };
}
