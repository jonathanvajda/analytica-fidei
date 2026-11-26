/** Create elements with textContent only: imported text is always data, never markup. */
export function createUiElement(tag, { text, className, ...attributes } = {}, children = []) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  element.append(...children);
  return element;
}

/** Download a portable JSON backup; browser effects live outside the analysis core. */
export function downloadProjectBackup(project) {
  downloadTextFile(JSON.stringify(project, null, 2), `${safeFileStem(project.name)}.json`, 'application/json');
}

export function safeFileStem(name) {
  return String(name).replace(/[^\p{L}\p{N}_-]/gu, '_') || 'analysis';
}

export function downloadTextFile(text, filename, type = 'text/plain;charset=utf-8') {
  downloadBlob(new Blob([text], { type }), filename);
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = createUiElement('a', { href: url, download: filename });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Rasterize the standalone SVG at a readable 2× scale without taking a UI screenshot. */
export async function downloadSvgPng(svg, filename, scale = 2) {
  if (typeof svg !== 'string' || !svg.includes('<svg') || !Number.isFinite(scale) || scale <= 0) throw new Error('Invalid SVG raster export.');
  const size = /<svg\b[^>]*\bwidth="(\d+(?:\.\d+)?)"[^>]*\bheight="(\d+(?:\.\d+)?)"/i.exec(svg);
  if (!size) throw new Error('SVG export has no raster dimensions.');
  const width = Math.ceil(Number(size[1]) * scale);
  const height = Math.ceil(Number(size[2]) * scale);
  const sourceUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = new Image();
    image.src = sourceUrl;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('PNG canvas is unavailable.');
    context.drawImage(image, 0, 0, width, height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('PNG encoding failed.');
    downloadBlob(blob, filename);
  } finally { URL.revokeObjectURL(sourceUrl); }
}
