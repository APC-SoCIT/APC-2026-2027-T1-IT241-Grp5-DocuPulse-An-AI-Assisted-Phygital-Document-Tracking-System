"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../../../lib/supabase/client";
import {
  ACCEPT,
  BUCKET,
  MAX_FILES,
  checkFile,
  formatSize,
  uploadAttachment,
} from "./attachments";

type Attachment = {
  id: string;
  file_name: string;
  file_path: string;
  file_size: number;
  created_at: string;
};

export default function RequestAttachments({
  requisitionId,
}: Readonly<{ requisitionId: string }>) {
  const [files, setFiles] = useState<Attachment[]>([]);
  const [canEdit, setCanEdit] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const [userResult, requestResult, listResult] = await Promise.all([
      supabase.auth.getUser(),
      supabase
        .from("requisitions")
        .select("requestor_id, overall_status")
        .eq("id", requisitionId)
        .maybeSingle(),
      supabase
        .from("request_attachments")
        .select("id, file_name, file_path, file_size, created_at")
        .eq("requisition_id", requisitionId)
        .order("created_at", { ascending: true }),
    ]);

    // Only the requestor can add or remove files, and only while Pending
    setCanEdit(
      Boolean(userResult.data.user) &&
        requestResult.data?.requestor_id === userResult.data.user?.id &&
        requestResult.data?.overall_status === "Pending"
    );

    if (listResult.error) {
      setErrorMessage("Could not load the attachments.");
    } else {
      setFiles((listResult.data ?? []) as Attachment[]);
    }
    setLoading(false);
  }, [requisitionId]);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    void load();
  }, [load]);
  /* eslint-enable react-hooks/set-state-in-effect */

  async function handleChoose(e: React.ChangeEvent<HTMLInputElement>) {
    const chosen = Array.from(e.target.files ?? []);
    e.target.value = ""; // lets the same file be chosen again
    if (chosen.length === 0) return;

    setMessage("");
    setErrorMessage("");

    if (files.length + chosen.length > MAX_FILES) {
      setErrorMessage(
        `A request can have at most ${MAX_FILES} files. You can add ${Math.max(
          0,
          MAX_FILES - files.length
        )} more.`
      );
      return;
    }

    for (const file of chosen) {
      const problem = checkFile(file);
      if (problem) {
        setErrorMessage(problem);
        return;
      }
    }

    setBusy(true);
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      setErrorMessage("Your session has expired. Please sign in again.");
      setBusy(false);
      return;
    }

    const failures: string[] = [];
    for (const file of chosen) {
      const problem = await uploadAttachment(
        requisitionId,
        userData.user.id,
        file
      );
      if (problem) failures.push(problem);
    }

    await load();
    setBusy(false);

    if (failures.length > 0) {
      setErrorMessage(failures.join(" "));
    } else {
      setMessage(
        chosen.length === 1 ? "1 file added." : `${chosen.length} files added.`
      );
    }
  }

  async function openFile(file: Attachment) {
    setErrorMessage("");

    // Open the tab first so the browser does not block it
    const tab = window.open("about:blank", "_blank");
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(file.file_path, 60);

    if (error || !data) {
      tab?.close();
      setErrorMessage("Could not open the file.");
      return;
    }

        if (tab) {
      tab.location.href = data.signedUrl;
    } else {
      window.location.assign(data.signedUrl);
    }
  }

  async function removeFile(file: Attachment) {
    if (!window.confirm(`Remove ${file.file_name}?`)) return;

    setMessage("");
    setErrorMessage("");
    setBusy(true);

    const { data, error } = await supabase.storage
      .from(BUCKET)
      .remove([file.file_path]);

    if (error || !data || data.length === 0) {
      setErrorMessage("Could not remove the file.");
      setBusy(false);
      return;
    }

    const { error: rowError } = await supabase
      .from("request_attachments")
      .delete()
      .eq("id", file.id);

    await load();
    setBusy(false);

    if (rowError) {
      setErrorMessage("The file was removed, but the list could not be updated.");
    } else {
      setMessage("File removed.");
    }
  }

  if (loading) return null;

  // Nothing to show to someone who cannot add files
  if (files.length === 0 && !canEdit) return null;

  return (
    <div className="border-t border-slate-200 pt-6">
      <h3 className="text-sm font-semibold text-slate-800">
        Attachments ({files.length})
      </h3>

      <div className="mt-3 space-y-3">
        {files.length === 0 ? (
          <p className="text-sm text-slate-500">No files attached.</p>
        ) : (
          <ul className="divide-y divide-slate-200 rounded-md border border-slate-300">
            {files.map((file) => (
              <li
                key={file.id}
                className="flex items-center justify-between gap-3 px-4 py-2"
              >
                <button
                  type="button"
                  onClick={() => void openFile(file)}
                  className="min-w-0 truncate text-left text-sm font-medium text-[#003B7A] hover:underline"
                  title={file.file_name}
                >
                  {file.file_name}
                </button>
                <span className="flex shrink-0 items-center gap-4">
                  <span className="text-xs text-slate-500">
                    {formatSize(file.file_size)}
                  </span>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => void removeFile(file)}
                      disabled={busy}
                      className="text-sm text-red-600 hover:underline disabled:opacity-60"
                    >
                      Remove
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}

        {canEdit && (
          <div>
            <input
              ref={inputRef}
              type="file"
              multiple
              accept={ACCEPT}
              onChange={handleChoose}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={busy || files.length >= MAX_FILES}
              className="rounded-md border border-[#003B7A] px-4 py-2 text-sm font-semibold text-[#003B7A] transition hover:bg-[#003B7A] hover:text-white disabled:opacity-60"
            >
              {busy ? "Working..." : "+ Add files"}
            </button>
            <p className="mt-2 text-xs text-slate-500">
              Up to {MAX_FILES} files, 5 MB each. PDF, PNG, JPG, Word (.docx), or
              Excel (.xlsx). You can add or remove files while the request is
              pending.
            </p>
          </div>
        )}

        {errorMessage && (
          <p className="rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700">
            {errorMessage}
          </p>
        )}
        {message && (
          <p className="rounded-md border border-green-300 bg-green-50 px-4 py-2 text-sm text-green-800">
            {message}
          </p>
        )}
      </div>
    </div>
  );
}
