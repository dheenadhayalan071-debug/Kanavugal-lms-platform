import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { parseQuestionBankText } from './questionBankParser';

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export { parseQuestionBankText };
export type { ParsedExamQuestion } from './questionBankParser';

/** Reads selectable text in the browser; the PDF bytes are not uploaded or retained. */
export async function extractQuestionBankPdf(file: File): Promise<string> {
  if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
    throw new Error('Choose a PDF file.');
  }
  if (file.size === 0 || file.size > 25 * 1024 * 1024) {
    throw new Error('The PDF must be smaller than 25 MB.');
  }
  const document = await getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  try {
    if (document.numPages > 300) throw new Error('This PDF has more than 300 pages. Split it into smaller question banks and try again.');
    const pageText: string[] = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      let line = '';
      const lines: string[] = [];
      for (const item of content.items) {
        if (!('str' in item) || !item.str) continue;
        line += `${item.str}${item.hasEOL ? '\n' : ' '}`;
        if (item.hasEOL) { lines.push(line); line = ''; }
      }
      if (line.trim()) lines.push(line);
      pageText.push(lines.join('\n'));
    }
    const text = pageText.join('\n');
    if (text.trim().length < 40) {
      throw new Error('No selectable text was found. This looks like a scanned PDF; upload a searchable PDF or add OCR before importing.');
    }
    return text;
  } finally {
    await document.cleanup();
  }
}
