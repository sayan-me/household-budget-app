// Native PDF text extraction goes through the hidden react-native-webview
// (assets/pdf-reader.html) so pdf.js never runs inside Hermes.

export type PdfExtractorHandler = (data: Uint8Array, password?: string) => Promise<string[]>;

let handler: PdfExtractorHandler | null = null;

export function registerPdfExtractor(next: PdfExtractorHandler | null): void {
  handler = next;
}

export async function extractPdfTextLines(
  data: Uint8Array,
  password?: string
): Promise<string[]> {
  if (!handler) {
    throw new Error('The PDF reader is still loading. Try again in a moment.');
  }
  return handler(data, password);
}
