# FileKit

A responsive, browser-based toolbox for common image and PDF tasks. The static webpage is built with HTML, CSS, and JavaScript; image work uses the browser Canvas API, while PDF operations use [PDF-lib](https://github.com/Hopding/pdf-lib) loaded from a CDN when needed.

## Available tools

**Images:** convert to PNG, JPEG, or WEBP; adjust JPEG/WEBP quality; crop by dragging on the preview; and resize to custom dimensions.

**PDFs:** apply a uniform page crop margin, merge multiple PDFs, extract a page range from one PDF, or re-save a PDF with object streams enabled. The re-save option does not recompress embedded images, so it may not reduce every PDF's size.

## Run locally

Open `index.html` in a modern browser. Image tools run offline after the page loads. PDF tools require an internet connection the first time so the browser can load PDF-lib from unpkg.com. No files are uploaded to a server.

## Notes

- Browser-supported image formats are required. Animated GIFs are processed as a still image.
- PDF crop changes the visible crop box; it does not erase the cropped content from the PDF.
- This project is a static site and can be hosted with GitHub Pages.
