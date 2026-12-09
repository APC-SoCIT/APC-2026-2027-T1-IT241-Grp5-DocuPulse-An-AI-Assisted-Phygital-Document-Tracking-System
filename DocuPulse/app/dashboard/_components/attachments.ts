import { supabase } from "../../../lib/supabase/client";

export const BUCKET = "request-attachments";
export const MAX_FILES = 5;
export const MAX_BYTES = 5 * 1024 * 1024;

// The file types the storage accepts (it checks again on its side)
export const ACCEPT = ".pdf,.png,.jpg,.jpeg,.docx,.xlsx";

const typeByExtension: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

function extensionOf(name: string) {
  const dot = name.lastIndexOf(".");
  return dot < 0 ? "" : name.slice(dot + 1).toLowerCase();
}

function contentTypeOf(file: File): string | null {
  return typeByExtension[extensionOf(file.name)] ?? null;
}

// Returns a message if the file cannot be used, or null if it is fine
export function checkFile(file: File): string | null {
  if (!contentTypeOf(file)) {
    return `${file.name}: only PDF, PNG, JPG, Word (.docx), or Excel (.xlsx) files are allowed.`;
  }
  if (file.size === 0) {
    return `${file.name} is empty.`;
  }
  if (file.size > MAX_BYTES) {
    return `${file.name} is larger than 5 MB.`;
  }
  return null;
}

export function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function startsWith(bytes: Uint8Array, signature: number[]) {
  return signature.every((value, index) => bytes[index] === value);
}

// Looks inside the file: does it really start like the type its name claims?
// (Word and Excel files are zip packages, so they share one starting pattern.)
export async function checkFileContent(file: File): Promise<string | null> {
  const extension = extensionOf(file.name);

  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  } catch {
    return `${file.name}: the file could not be read.`;
  }

  let genuine = false;
  if (extension === "pdf") {
    genuine = new TextDecoder("latin1").decode(bytes).includes("%PDF-");
  } else if (extension === "png") {
    genuine = startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  } else if (extension === "jpg" || extension === "jpeg") {
    genuine = startsWith(bytes, [0xff, 0xd8, 0xff]);
  } else if (extension === "docx" || extension === "xlsx") {
    genuine = startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]);
  }

  return genuine
    ? null
    : `${file.name}: the file's content does not match its type. Please attach a real PDF, PNG, JPG, Word, or Excel file.`;
}

// Uploads one file and records it. Returns an error message, or null on success.
export async function uploadAttachment(
  requisitionId: string,
  userId: string,
  file: File
): Promise<string | null> {
  const contentType = contentTypeOf(file);
  if (!contentType) {
    return `${file.name}: this file type is not allowed.`;
  }

  const contentProblem = await checkFileContent(file);
  if (contentProblem) {
    return contentProblem;
  }

  const safeName = file.name.replace(/[^A-Za-z0-9._-]+/g, "_").slice(-100);
  const path = `${requisitionId}/${crypto.randomUUID()}-${safeName}`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType, upsert: false });

  if (uploadError) {
    return `${file.name}: ${uploadError.message}`;
  }

  const { error: rowError } = await supabase.from("request_attachments").insert({
    requisition_id: requisitionId,
    file_name: file.name,
    file_path: path,
    file_size: file.size,
    content_type: contentType,
    uploaded_by: userId,
  });

  if (rowError) {
    // Do not leave a file behind that nobody can see
    await supabase.storage.from(BUCKET).remove([path]);
    return `${file.name}: ${rowError.message}`;
  }

  return null;
}