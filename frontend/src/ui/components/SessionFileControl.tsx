import { useId, useRef, type ChangeEvent } from "react";
import { Button } from "../../components/ui/Button";
import { Notice } from "../../components/ui/Notice";

interface SessionFileControlProps {
  onSaveSessionFile?: () => void;
  onOpenSessionFile?: (rawJson: string) => void;
  openError?: string | null;
}

/**
 * Shared Level 2 local Session File control (`Section 3`).
 * Reads chosen files via client-side FileReader and lets callers trigger manual Blob downloads
 * with zero network transfer and zero browser storage.
 */
export function SessionFileControl({
  onSaveSessionFile,
  onOpenSessionFile,
  openError = null
}: SessionFileControlProps) {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function handleFileSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !onOpenSessionFile) {
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      onOpenSessionFile(typeof reader.result === "string" ? reader.result : "");
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    };
    reader.onerror = () => {
      onOpenSessionFile("");
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    };
    reader.readAsText(file);
  }

  return (
    <div className="br-screen-stack">
      {onSaveSessionFile && (
        <Notice
          tone="warn"
          message="This file contains your client's text. Store it safely."
        />
      )}

      <div className="br-start-actions">
        {onSaveSessionFile && (
          <Button variant="secondary" icon="download" onClick={onSaveSessionFile}>
            Save session file
          </Button>
        )}

        {onOpenSessionFile && (
          <>
            <input
              ref={fileInputRef}
              id={inputId}
              type="file"
              accept=".json,application/json"
              className="sr-only"
              aria-label="Open session file"
              onChange={handleFileSelected}
            />
            <Button
              variant="secondary"
              icon="fileText"
              onClick={() => fileInputRef.current?.click()}
            >
              Open session file
            </Button>
          </>
        )}
      </div>

      {openError && <Notice tone="error" message={openError} />}
    </div>
  );
}
