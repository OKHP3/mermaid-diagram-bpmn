import { useEffect, useId, useRef, useState } from "react";
import { ImagePlus } from "lucide-react";

const formats = ["image/png", "image/jpeg", "image/webp"];

// Check the file itself before creating a local preview. A file picker may
// supply the selected extension's MIME type for a renamed file.
async function isRaster(file: File) {
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const begins = (...bytes: number[]) => bytes.every((byte, i) => head[i] === byte);
  if (file.type === "image/jpeg") return begins(0xff, 0xd8, 0xff);
  if (file.type === "image/png") return begins(137, 80, 78, 71, 13, 10, 26, 10);
  return file.type === "image/webp" && begins(82, 73, 70, 70)
    && String.fromCharCode(...head.slice(8)) === "WEBP";
}

type PhotoIntakeProps = {
  hidden: boolean;
  onAdd: (evidence: string, questions: string[]) => boolean;
};

export function PhotoIntake({ hidden, onAdd }: PhotoIntakeProps) {
  const picker = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState("");
  const [label, setLabel] = useState("");
  const [notes, setNotes] = useState("");
  const [questions, setQuestions] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const hint = useId();

  useEffect(() => {
    if (!file) return;
    let active = true;
    let url: string | undefined;
    async function open(image: File) {
      try {
        if (!(await isRaster(image))) throw new Error();
        if (!active) return;
        url = URL.createObjectURL(image);
        setPreview(url);
      } catch {
        if (active) {
          if (picker.current) picker.current.value = "";
          setFile(undefined);
          setError("This file could not be opened. Choose a JPEG, PNG or WebP image.");
        }
      }
    }
    void open(file);
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);

  function select(image?: File) {
    setPreview("");
    setError("");
    setMessage("");
    if (!image || !formats.includes(image.type) || image.size === 0 || image.size > 12_000_000) {
      if (picker.current) picker.current.value = "";
      setFile(undefined);
      if (image) setError("Choose a JPEG, PNG or WebP image up to 12 MB.");
      return;
    }
    setFile(image);
  }

  function addNotes() {
    const source = label.trim();
    const evidence = notes.trim() ? `[${source}] User transcription: ${notes.trim()}` : "";
    const open = questions.split(/\r?\n/).map(q => q.trim()).filter(Boolean)
      .map(q => `[${source}] ${q}`);
    if (!onAdd(evidence, open)) {
      setMessage("The notes could not be added. Check the brief limits above. Your entries are still here.");
      return;
    }
    setNotes("");
    setQuestions("");
    setMessage("Notes added. Review the evidence above and the questions in People & steps.");
  }

  return (
    <details hidden={hidden} className="intake-details intake-photo">
      <summary>Use a photo or sketch</summary>
      <p id={hint}>
        Read the image here or work from a transcription. The preview stays in
        this tab. Give the source a short label and choose Add notes to brief
        to save your text. The image and its file name stay out of downloads.
      </p>
      <label className="intake-file">
        <ImagePlus size={22} aria-hidden="true" />
        <span>Photo or sketch<small>JPEG, PNG or WebP up to 12 MB</small></span>
        <input ref={picker} type="file" accept={formats.join(",")} aria-label="Photo or sketch"
          aria-describedby={hint} onChange={(event) => {
            const image = event.currentTarget.files?.[0];
            if (image) select(image);
          }} />
      </label>
      {error && <p role="alert" className="intake-error">{error}</p>}
      {preview && (
        <figure>
          <img src={preview} alt="Local process reference" onError={() => {
            select();
            setError("The preview could not be decoded. Choose another image or type the notes below.");
          }} />
          <figcaption>
            <span>Local preview</span>
            <button type="button" className="intake-add" onClick={() => select()}>
              Remove preview
            </button>
          </figcaption>
        </figure>
      )}
      <label className="intake-field">
        <span>Source label</span>
        <input value={label} maxLength={120} placeholder="Sketch A, upper left"
          onChange={e => { setLabel(e.target.value); setMessage(""); }} />
      </label>
      <label className="intake-field">
        <span>Visible steps and connections</span>
        <small>Copy labels and clear arrow directions. Leave out names and sensitive details.</small>
        <textarea rows={3} maxLength={10000} value={notes}
          onChange={e => { setNotes(e.target.value); setMessage(""); }} />
      </label>
      <label className="intake-field">
        <span>Questions to resolve</span>
        <small>Ask about unclear arrows, roles or missing steps. Enter one question per line.</small>
        <textarea rows={2} maxLength={10000} value={questions}
          onChange={e => { setQuestions(e.target.value); setMessage(""); }} />
      </label>
      <button type="button" className="forge-btn-outline" onClick={addNotes}
        disabled={!label.trim() || (!notes.trim() && !questions.trim())}>
        Add notes to brief
      </button>
      <p role="status">{message}</p>
    </details>
  );
}
