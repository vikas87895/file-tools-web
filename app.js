'use strict';

const $ = (selector) => document.querySelector(selector);
const imageInput = $('#image-input');
const imageDropzone = $('#image-dropzone');
const pdfInput = $('#pdf-input');
const pdfDropzone = $('#pdf-dropzone');
const imageCanvas = $('#image-canvas');
const imageContext = imageCanvas.getContext('2d');
let imageFile = null;
let sourceImage = null;
let cropRect = null;
let cropStart = null;
let pdfFiles = [];
let pdfLibPromise;

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
function showMessage(element, message, isError = false) {
  element.textContent = message;
  element.classList.toggle('error', isError);
}
function setMode(mode) {
  const isImage = mode === 'image';
  $('#image-panel').classList.toggle('hidden', !isImage);
  $('#pdf-panel').classList.toggle('hidden', isImage);
  $('#workspace-title').textContent = isImage ? 'Image studio' : 'PDF studio';
  document.querySelectorAll('[data-mode]').forEach((button) => {
    const active = button.dataset.mode === mode;
    if (button.classList.contains('tab')) {
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
    } else button.classList.toggle('selected', active);
  });
}
document.querySelectorAll('[data-mode]').forEach((button) => button.addEventListener('click', () => setMode(button.dataset.mode)));

function updateImageSummary() {
  if (!imageFile) {
    $('#output-summary').textContent = 'Choose an image to get started';
    return;
  }
  const format = $('#image-format').selectedOptions[0].textContent;
  const width = Number($('#resize-width').value) || sourceImage.naturalWidth;
  const height = Number($('#resize-height').value) || sourceImage.naturalHeight;
  const hasCrop = Boolean(cropRect && cropRect.width > 0 && cropRect.height > 0);
  $('#output-summary').textContent = `${format} · ${width} × ${height}px${hasCrop ? ' · crop selected' : ''}`;
}
function loadImage(file) {
  if (!file || !file.type.startsWith('image/')) {
    showMessage($('#image-message'), 'Please choose a valid image file.', true);
    return;
  }
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => {
    if (sourceImage?.src.startsWith('blob:')) URL.revokeObjectURL(sourceImage.src);
    imageFile = file;
    sourceImage = image;
    cropRect = null;
    imageCanvas.width = image.naturalWidth;
    imageCanvas.height = image.naturalHeight;
    imageContext.clearRect(0, 0, imageCanvas.width, imageCanvas.height);
    imageContext.drawImage(image, 0, 0);
    $('#image-name').textContent = file.name;
    $('#image-info').textContent = `${image.naturalWidth} × ${image.naturalHeight}px · ${formatBytes(file.size)}`;
    $('#image-dropzone').classList.add('hidden');
    $('#image-preview-wrap').classList.remove('hidden');
    $('#process-image').disabled = false;
    $('#clear-crop').disabled = false;
    $('#crop-selection').classList.add('hidden');
    $('#resize-width').value = '';
    $('#resize-height').value = '';
    showMessage($('#image-message'), '');
    updateImageSummary();
    URL.revokeObjectURL(url);
  };
  image.onerror = () => {
    URL.revokeObjectURL(url);
    showMessage($('#image-message'), 'This image could not be opened by your browser.', true);
  };
  image.src = url;
}
imageInput.addEventListener('change', () => loadImage(imageInput.files[0]));
$('#clear-image').addEventListener('click', () => {
  if (sourceImage?.src.startsWith('blob:')) URL.revokeObjectURL(sourceImage.src);
  imageFile = null; sourceImage = null; cropRect = null; imageInput.value = '';
  $('#image-dropzone').classList.remove('hidden'); $('#image-preview-wrap').classList.add('hidden');
  $('#process-image').disabled = true; $('#clear-crop').disabled = true;
  $('#crop-selection').classList.add('hidden'); showMessage($('#image-message'), ''); updateImageSummary();
});
['image-format', 'resize-width', 'resize-height'].forEach((id) => $(`#${id}`).addEventListener('input', updateImageSummary));
$('#quality').addEventListener('input', (event) => { $('#quality-value').textContent = `${event.target.value}%`; });
$('#clear-crop').addEventListener('click', () => { cropRect = null; $('#crop-selection').classList.add('hidden'); updateImageSummary(); });

function setupDropzone(zone, onFiles) {
  ['dragenter', 'dragover'].forEach((eventName) => zone.addEventListener(eventName, (event) => { event.preventDefault(); zone.classList.add('drag-over'); }));
  ['dragleave', 'drop'].forEach((eventName) => zone.addEventListener(eventName, (event) => { event.preventDefault(); zone.classList.remove('drag-over'); }));
  zone.addEventListener('drop', (event) => onFiles(Array.from(event.dataTransfer.files)));
}
setupDropzone(imageDropzone, (files) => loadImage(files[0]));
setupDropzone(pdfDropzone, (files) => acceptPdfFiles(files));

imageCanvas.addEventListener('pointerdown', (event) => {
  if (!sourceImage) return;
  const rect = imageCanvas.getBoundingClientRect();
  const scaleX = imageCanvas.width / rect.width;
  const scaleY = imageCanvas.height / rect.height;
  cropStart = { x: Math.max(0, Math.min(imageCanvas.width, (event.clientX - rect.left) * scaleX)), y: Math.max(0, Math.min(imageCanvas.height, (event.clientY - rect.top) * scaleY)), rect };
  imageCanvas.setPointerCapture(event.pointerId);
  cropRect = { x: cropStart.x, y: cropStart.y, width: 0, height: 0 };
});
imageCanvas.addEventListener('pointermove', (event) => {
  if (!cropStart) return;
  const scaleX = imageCanvas.width / cropStart.rect.width;
  const scaleY = imageCanvas.height / cropStart.rect.height;
  const x = Math.max(0, Math.min(imageCanvas.width, (event.clientX - cropStart.rect.left) * scaleX));
  const y = Math.max(0, Math.min(imageCanvas.height, (event.clientY - cropStart.rect.top) * scaleY));
  cropRect = { x: Math.min(x, cropStart.x), y: Math.min(y, cropStart.y), width: Math.abs(x - cropStart.x), height: Math.abs(y - cropStart.y) };
  const visible = $('#crop-selection');
  visible.classList.remove('hidden');
  visible.style.left = `${cropRect.x / scaleX}px`;
  visible.style.top = `${cropRect.y / scaleY}px`;
  visible.style.width = `${cropRect.width / scaleX}px`;
  visible.style.height = `${cropRect.height / scaleY}px`;
  updateImageSummary();
});
function endCrop() {
  if (cropRect && (cropRect.width < 2 || cropRect.height < 2)) { cropRect = null; $('#crop-selection').classList.add('hidden'); }
  cropStart = null; updateImageSummary();
}
imageCanvas.addEventListener('pointerup', endCrop);
imageCanvas.addEventListener('pointercancel', endCrop);

$('#process-image').addEventListener('click', () => {
  if (!sourceImage || !imageFile) return;
  const button = $('#process-image'); button.disabled = true;
  try {
    const crop = cropRect && cropRect.width > 1 && cropRect.height > 1 ? cropRect : { x: 0, y: 0, width: sourceImage.naturalWidth, height: sourceImage.naturalHeight };
    const requestedWidth = Number($('#resize-width').value);
    const requestedHeight = Number($('#resize-height').value);
    if ((requestedWidth && !requestedHeight) || (!requestedWidth && requestedHeight)) throw new Error('Enter both a width and a height to resize.');
    const width = requestedWidth || Math.round(crop.width);
    const height = requestedHeight || Math.round(crop.height);
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 12000 || height > 12000) throw new Error('Resize dimensions must be whole numbers between 1 and 12,000.');
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d');
    if ($('#image-format').value === 'image/jpeg') { context.fillStyle = '#ffffff'; context.fillRect(0, 0, width, height); }
    context.drawImage(sourceImage, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height);
    const mime = $('#image-format').value;
    canvas.toBlob((blob) => {
      button.disabled = false;
      if (!blob) { showMessage($('#image-message'), 'Your browser could not create that image format. Try PNG or JPEG.', true); return; }
      const extension = mime === 'image/jpeg' ? 'jpg' : mime.split('/')[1];
      const base = imageFile.name.replace(/\.[^.]+$/, '') || 'image';
      const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `${base}-filekit.${extension}`; link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      showMessage($('#image-message'), `Done — ${formatBytes(blob.size)} ${blob.size <= imageFile.size ? `(saved ${Math.round((1 - blob.size / imageFile.size) * 100)}%)` : '(larger than original)'}.`);
    }, mime, Number($('#quality').value) / 100);
  } catch (error) {
    button.disabled = false; showMessage($('#image-message'), error.message, true);
  }
});

function acceptPdfFiles(files) {
  const valid = files.filter((file) => file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf'));
  if (valid.length !== files.length) showMessage($('#pdf-message'), 'Only PDF files are supported.', true);
  if (!valid.length) return;
  pdfFiles = valid;
  renderPdfFiles();
  updatePdfSummary();
  $('#pdf-dropzone').classList.add('hidden'); $('#pdf-files').classList.remove('hidden'); $('#process-pdf').disabled = false;
  if ($('#pdf-action').value === 'merge' && pdfFiles.length < 2) $('#pdf-action').value = 'crop';
  updatePdfSettings(); updatePdfSummary();
}
function renderPdfFiles() {
  const list = $('#pdf-files'); list.replaceChildren();
  pdfFiles.forEach((file) => {
    const row = document.createElement('div'); row.className = 'pdf-file';
    const icon = document.createElement('span'); icon.className = 'pdf-file-icon'; icon.textContent = 'PDF';
    const name = document.createElement('span'); name.className = 'pdf-file-name'; name.textContent = file.name;
    const size = document.createElement('span'); size.className = 'pdf-file-size'; size.textContent = formatBytes(file.size);
    row.append(icon, name, size); list.append(row);
  });
  const clear = document.createElement('button'); clear.type = 'button'; clear.className = 'text-button'; clear.textContent = 'Remove files'; clear.addEventListener('click', clearPdfFiles); list.append(clear);
}
function clearPdfFiles() {
  pdfFiles = []; pdfInput.value = ''; $('#pdf-dropzone').classList.remove('hidden'); $('#pdf-files').classList.add('hidden'); $('#process-pdf').disabled = true; showMessage($('#pdf-message'), ''); updatePdfSummary();
}
pdfInput.addEventListener('change', () => acceptPdfFiles(Array.from(pdfInput.files)));
function updatePdfSettings() {
  const action = $('#pdf-action').value;
  $('#crop-settings').classList.toggle('hidden', action !== 'crop');
  $('#range-settings').classList.toggle('hidden', action !== 'split');
  $('#process-pdf').querySelector('span:first-child').textContent = action === 'crop' ? 'Crop PDF pages' : action === 'merge' ? 'Merge PDFs' : action === 'split' ? 'Extract pages' : 'Optimize PDF';
  if (action === 'merge' && pdfFiles.length === 1) showMessage($('#pdf-message'), 'Choose at least two files to merge.', true);
  else showMessage($('#pdf-message'), '');
  updatePdfSummary();
}
function updatePdfSummary() {
  if (!pdfFiles.length) { $('#pdf-summary').textContent = 'Choose one or more PDF files'; return; }
  const labels = { crop: 'Crop page margins', merge: 'Merge selected files', split: 'Extract page range', optimize: 'Rewrite PDF structure' };
  $('#pdf-summary').textContent = `${labels[$('#pdf-action').value]} · ${pdfFiles.length} file${pdfFiles.length === 1 ? '' : 's'}`;
}
$('#pdf-action').addEventListener('change', updatePdfSettings);
function loadPdfLib() {
  if (window.PDFLib) return Promise.resolve(window.PDFLib);
  if (!pdfLibPromise) pdfLibPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script'); script.src = 'https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js';
    script.onload = () => window.PDFLib ? resolve(window.PDFLib) : reject(new Error('PDF library failed to initialize.'));
    script.onerror = () => reject(new Error('Could not load the PDF library. Check your internet connection and try again.'));
    document.head.append(script);
  });
  return pdfLibPromise;
}
function downloadBytes(bytes, filename) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const link = document.createElement('a'); link.href = url; link.download = filename; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function parsePageRange(input, count) {
  if (!input.trim()) throw new Error('Enter the pages to extract, for example 1-3, 5.');
  const pages = new Set();
  for (const part of input.split(',')) {
    const value = part.trim();
    const match = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(value);
    if (!match) throw new Error(`Invalid page range: ${value}`);
    const start = Number(match[1]); const end = Number(match[2] || match[1]);
    if (start < 1 || end < start || end > count) throw new Error(`Page range ${value} is outside 1-${count}.`);
    for (let page = start; page <= end; page++) pages.add(page - 1);
  }
  return [...pages].sort((a, b) => a - b);
}
$('#process-pdf').addEventListener('click', async () => {
  if (!pdfFiles.length) return;
  const action = $('#pdf-action').value;
  if (action === 'merge' && pdfFiles.length < 2) { showMessage($('#pdf-message'), 'Choose at least two PDF files to merge.', true); return; }
  const button = $('#process-pdf'); button.disabled = true; showMessage($('#pdf-message'), 'Processing your PDF…');
  try {
    const { PDFDocument } = await loadPdfLib();
    const documents = await Promise.all(pdfFiles.map(async (file) => PDFDocument.load(await file.arrayBuffer())));
    if (action === 'merge') {
      const merged = await PDFDocument.create();
      for (const document of documents) {
        const pages = await merged.copyPages(document, document.getPageIndices());
        pages.forEach((page) => merged.addPage(page));
      }
      downloadBytes(await merged.save({ useObjectStreams: true }), 'merged-filekit.pdf');
    } else if (action === 'split') {
      if (documents.length !== 1) throw new Error('Choose a single PDF to extract pages from.');
      const indices = parsePageRange($('#page-range').value, documents[0].getPageCount());
      const output = await PDFDocument.create();
      (await output.copyPages(documents[0], indices)).forEach((page) => output.addPage(page));
      downloadBytes(await output.save({ useObjectStreams: true }), 'extracted-pages.pdf');
    } else if (action === 'crop') {
      if (documents.length !== 1) throw new Error('Choose a single PDF to crop.');
      const margin = Number($('#crop-margin').value);
      if (!Number.isFinite(margin) || margin < 0 || margin > 500) throw new Error('Crop margin must be between 0 and 500 points.');
      for (const page of documents[0].getPages()) {
        const { width, height } = page.getSize();
        if (width <= margin * 2 || height <= margin * 2) throw new Error('The crop margin is too large for one or more pages.');
        page.setCropBox(margin, margin, width - margin * 2, height - margin * 2);
      }
      downloadBytes(await documents[0].save({ useObjectStreams: true }), 'cropped-filekit.pdf');
    } else {
      if (documents.length !== 1) throw new Error('Choose a single PDF to optimize.');
      downloadBytes(await documents[0].save({ useObjectStreams: true }), 'optimized-filekit.pdf');
    }
    showMessage($('#pdf-message'), action === 'optimize' ? 'Done — PDF re-saved with optimized object streams. Embedded images are not recompressed.' : 'Done — your download should start shortly.');
  } catch (error) { showMessage($('#pdf-message'), error.message || 'The PDF could not be processed.', true); }
  finally { button.disabled = false; }
});
updateImageSummary(); updatePdfSummary();
