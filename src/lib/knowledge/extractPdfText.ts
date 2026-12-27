import { extractText, getDocumentProxy } from "unpdf";

export const MAX_PDF_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_PDF_PAGES = 50;
export const MAX_PDF_EXTRACTED_CHARS = 200_000;

export class PdfExtractionError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function isPasswordError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const name = "name" in error && typeof error.name === "string" ? error.name : "";
  const msg =
    "message" in error && typeof error.message === "string"
      ? error.message.toLowerCase()
      : "";
  return (
    name === "PasswordException" ||
    msg.includes("password") ||
    msg.includes("encrypted")
  );
}

function hasPdfHeader(bytes: Uint8Array): boolean {
  if (bytes.length < 5) return false;
  // Allow leading whitespace/BOM before %PDF-
  const headerSlice = new TextDecoder("ascii").decode(bytes.subarray(0, 1024));
  return headerSlice.includes("%PDF-");
}

/**
 * Extracts selectable text from a PDF buffer while enforcing page count,
 * extracted text length, password protection, corruption, and image-only checks.
 */
export async function extractPdfText(
  bytes: Uint8Array
): Promise<{ text: string; pageCount: number }> {
  if (bytes.length === 0) {
    throw new PdfExtractionError("Uploaded file cannot be empty.", 400);
  }

  if (!hasPdfHeader(bytes)) {
    throw new PdfExtractionError(
      "Could not read this PDF. The file may be corrupted or not a valid PDF.",
      400
    );
  }

  let pdf: Awaited<ReturnType<typeof getDocumentProxy>> | null = null;

  try {
    try {
      pdf = await getDocumentProxy(bytes);
    } catch (error) {
      if (isPasswordError(error)) {
        throw new PdfExtractionError(
          "Password-protected PDFs are not supported. Please upload an unlocked PDF.",
          422
        );
      }
      throw new PdfExtractionError(
        "Could not read this PDF. The file may be corrupted or invalid.",
        400
      );
    }

    if (pdf.numPages <= 0) {
      throw new PdfExtractionError("This PDF contains no pages.", 400);
    }

    if (pdf.numPages > MAX_PDF_PAGES) {
      throw new PdfExtractionError(
        `PDF has too many pages (${pdf.numPages}). Maximum allowed is ${MAX_PDF_PAGES} pages.`,
        413
      );
    }

    let extractedRaw: string;
    try {
      const result = await extractText(pdf, { mergePages: true });
      extractedRaw = typeof result.text === "string" ? result.text : "";
    } catch (error) {
      if (isPasswordError(error)) {
        throw new PdfExtractionError(
          "Password-protected PDFs are not supported. Please upload an unlocked PDF.",
          422
        );
      }
      throw new PdfExtractionError(
        "Failed to extract text from this PDF. The file may be corrupted.",
        400
      );
    }

    const cleanedText = extractedRaw.replace(/\r\n?/g, "\n").trim();
    if (cleanedText.length === 0) {
      throw new PdfExtractionError(
        "No selectable text was found in this PDF. Scanned or image-only PDFs are not supported without OCR.",
        422
      );
    }

    if (cleanedText.length > MAX_PDF_EXTRACTED_CHARS) {
      throw new PdfExtractionError(
        `Extracted PDF text is too large (${cleanedText.length.toLocaleString()} characters). Maximum allowed is ${MAX_PDF_EXTRACTED_CHARS.toLocaleString()} characters.`,
        413
      );
    }

    return {
      text: cleanedText,
      pageCount: pdf.numPages,
    };
  } finally {
    if (pdf && typeof pdf.cleanup === "function") {
      try {
        await pdf.cleanup();
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}
