import { useId, useState } from "react";
import { BookOpen, Download } from "lucide-react";
import sheets from "@/data/process-worksheets.json";
import {
  blankChecks,
  canExclude,
  checks,
  supportedView,
  updateWorksheetQuestion,
  views,
  type View,
} from "@/lib/worksheet-review";
import type { ProcessBundle } from "@/lib/process-bundle";

type Sheet = keyof typeof sheets;
type Props = {
  stage: number;
  bundle: ProcessBundle;
  onAdd: (evidence: string, questions: string[]) => boolean;
};

export function IntakeWorksheets({ stage, bundle, onAdd }: Props) {
  const panel = useId();
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState<Sheet>("interview");
  const [message, setMessage] = useState("");
  const [role, setRole] = useState("");
  const [account, setAccount] = useState("");
  const [gap, setGap] = useState("");
  const [status, setStatus] = useState("Open");
  const [followUp, setFollowUp] = useState("");
  const [question, setQuestion] = useState("");
  const [answers, setAnswers] = useState(blankChecks);
  const [reviewed, setReviewed] = useState<ProcessBundle | null>(null);
  const [intent, setIntent] = useState<View | "">("");
  const [limits, setLimits] = useState("");
  const { file, skill } = sheets[sheet];
  const base = import.meta.env.BASE_URL;
  const complete = supportedView(question, answers, intent);
  const ready = complete && reviewed === bundle;
  const picking = sheet === "picker";
  const [purpose, diagram, tip] = intent ? views[intent] : [];
  const canAdd =
    sheet === "interview"
      ? role.trim() && account.trim()
      : sheet === "questions"
        ? gap.trim()
        : question.trim();

  function selectSheet(next: Sheet) {
    setSheet(next);
    setMessage("");
  }

  function add() {
    let evidence: string;
    let questions = bundle.pir.open_questions;
    if (sheet === "interview") {
      evidence = `Interview · ${role.trim()}\n${account.trim()}`;
    } else if (sheet === "questions") {
      const item = `[${status}] ${gap.trim()}`;
      const updated = updateWorksheetQuestion(questions, item);
      if (!updated) {
        setMessage(
          "Check the existing question in People & steps. Use its original wording to change status, or give a different question a new ID.",
        );
        return;
      }
      questions = updated;
      evidence = [item, followUp.trim()].filter(Boolean).join("\n");
    } else {
      evidence = [
        `Worksheet · ${ready ? "Draft for review" : "Hold"} · ${question.trim()}`,
        purpose && `${purpose} · ${ready ? diagram : "Evidence table"}`,
        ...answers.map(
          ({ result, note }, i) =>
            `${checks[i]} ${result || "Unknown"}${note.trim() ? " · " + note.trim() : ""}`,
        ),
        limits.trim(),
      ]
        .filter(Boolean)
        .join("\n");
    }
    if (!onAdd(evidence, questions)) {
      setMessage(
        "The brief limit was reached. Shorten the note or check the question count. Your entries are still here.",
      );
      return;
    }
    if (sheet === "interview") {
      setRole("");
      setAccount("");
    } else if (sheet === "questions") {
      setGap("");
      setStatus("Open");
      setFollowUp("");
    } else {
      setReviewed(null);
      setQuestion("");
      setLimits("");
      setAnswers(blankChecks());
      setIntent("");
    }
    setMessage(
      sheet === "questions"
        ? "Added to evidence and Questions to ask your team."
        : "Added to the evidence in Process brief.",
    );
  }

  return (
    <>
      <div className="intake-sheet-bar">
        <p className="workbench-eyebrow">Step {stage + 1} of 4</p>
        <button
          className="intake-text-link"
          aria-controls={panel}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <BookOpen size={15} aria-hidden="true" /> Worksheets
        </button>
      </div>
      <section
        id={panel}
        hidden={!open}
        aria-label="Process worksheets"
        className="intake-sheets"
        onChange={() => setMessage("")}
      >
        <div
          className="intake-sheet-choices"
          role="group"
          aria-label="Choose a worksheet"
        >
          {(Object.keys(sheets) as Sheet[]).map((key, i) => (
            <button
              key={key}
              aria-pressed={key === sheet}
              onClick={() => selectSheet(key)}
            >
              <span aria-hidden="true">0{i + 1}</span>
              {sheets[key].title}
            </button>
          ))}
        </div>
        <p className="intake-help">
          Add only notes you can share. Unadded entries stay in this tab until
          you change briefs, leave or reload. For practice, use the fictional
          case in the Markdown download.
        </p>
        {sheet === "interview" ? (
          <>
            <h3>Walk through one recent case</h3>
            <p>
              Ask permission to take notes and separately to share them. Ask one
              question at a time. What started the work? What happened next? How
              did you know the next role accepted it?
            </p>
            <label className="intake-field">
              <span>Case alias and interviewee role</span>
              <input
                value={role}
                onChange={(e) => setRole(e.target.value)}
                maxLength={160}
              />
            </label>
            <label className="intake-field">
              <span>Events and evidence IDs</span>
              <small>
                Read the sequence back. Separate observations, recollections and
                written rules. Put disagreements in Open questions.
              </small>
              <textarea
                rows={4}
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                maxLength={10000}
              />
            </label>
          </>
        ) : sheet === "questions" ? (
          <>
            <h3>Track one missing or disputed fact</h3>
            <p>
              Keep the investigation owner separate from the person who may have
              done the work. Verify any correction before closing a question in
              People &amp; steps.
            </p>
            <label className="intake-field">
              <span>Question ID and question</span>
              <small>
                Start with an ID such as Q1. Reuse the wording to update its status.
                Earlier notes stay in the evidence.
              </small>
              <input
                value={gap}
                onChange={(e) => setGap(e.target.value)}
                maxLength={10000}
              />
            </label>
            <label className="intake-field">
              <span>Question status</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option>Open</option>
                <option>Disputed</option>
                <option>Reopened</option>
              </select>
            </label>
            <label className="intake-field">
              <span>Evidence, impact and next check</span>
              <small>
                List each account, what must wait, who will check and when.
                Leave unknowns explicit.
              </small>
              <textarea
                rows={3}
                value={followUp}
                onChange={(e) => setFollowUp(e.target.value)}
                maxLength={10000}
              />
            </label>
          </>
        ) : (
          <>
            <h3>
              {picking
                ? "Choose the simplest supported view"
                : "Check the evidence for one view"}
            </h3>
            <p>
              Use the same question for both sheets. This check does not score
              the process record or grant approval.
            </p>
            <label className="intake-field">
              <span>Reader’s question and scope</span>
              <input
                value={question}
                maxLength={500}
                onChange={(e) => {
                  setQuestion(e.target.value);
                  setReviewed(null);
                }}
              />
            </label>
            <label className="intake-field">
              <span>What should the reader see?</span>
              <select
                value={intent}
                onChange={(e) => {
                  const focus = e.target.value as View | "";
                  setIntent(focus);
                  setAnswers(
                    answers.map((answer, index) =>
                      answer.result === "N/A" && !canExclude(index, focus)
                        ? { result: "", note: "" }
                        : answer,
                    ),
                  );
                  setReviewed(null);
                }}
              >
                <option value="">Choose a focus</option>
                {Object.entries(views).map(([key, [label]]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {!picking && (
              <fieldset>
                <legend>
                  Give evidence IDs for Yes, a question ID for a gap or a reason
                  for N/A.
                </legend>
                {checks.map((check, i) => {
                  const answer = answers[i];
                  function change(patch: Partial<typeof answer>) {
                    setReviewed(null);
                    setAnswers(
                      answers.map((row, j) =>
                        j === i ? { ...row, ...patch } : row,
                      ),
                    );
                  }
                  return (
                    <div className="intake-sheet-check" key={check}>
                      <label htmlFor={`${panel}-check-${i}`}>{check}</label>
                      <select
                        id={`${panel}-check-${i}`}
                        value={answer.result}
                        onChange={(e) => change({ result: e.target.value })}
                      >
                        <option value="">Unknown</option>
                        <option>Yes</option>
                        <option>No</option>
                        {canExclude(i, intent) && <option>N/A</option>}
                      </select>
                      <input
                        aria-label={`Reference for ${check}`}
                        placeholder="ID or reason"
                        value={answer.note}
                        maxLength={180}
                        onChange={(e) => change({ note: e.target.value })}
                      />
                    </div>
                  );
                })}
              </fieldset>
            )}
            <label className="intake-field">
              <span>Limits and next steps</span>
              <small>
                Explain any exclusions. For a hold, include an open ID, the role
                checking it and a review date.
              </small>
              <textarea
                rows={2}
                value={limits}
                onChange={(e) => {
                  setLimits(e.target.value);
                  setReviewed(null);
                }}
                maxLength={2000}
              />
            </label>
            {!picking && (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  disabled={!complete}
                  checked={ready}
                  onChange={(e) =>
                    setReviewed(e.target.checked ? bundle : null)
                  }
                />
                I checked these answers against the current brief and question.
              </label>
            )}
            <div className="intake-sheet-outcome" aria-live="polite">
              <strong>
                {ready ? "Draft for review" : "Hold"}
                {picking && ` · ${ready ? diagram : "Evidence table"}`}
              </strong>
              <p>
                {intent === "unknown"
                  ? tip
                  : !ready
                    ? "Choose a focus and confirm the ten readiness checks for this question before drawing."
                    : picking
                      ? tip
                      : "Keep unsupported claims outside this view."}
              </p>
              {picking && (
                <p>
                  Guided intake accepts only process-map. Keep other formats in a
                  separate viewer. The picker never changes your source.
                </p>
              )}
            </div>
            <button
              className="intake-add"
              onClick={() => selectSheet(picking ? "readiness" : "picker")}
            >
              {picking
                ? "Review readiness checks"
                : "Continue to diagram type picker"}
            </button>
            <p className="intake-help">
              Add this assessment to start a fresh one. To include a diagram
              choice, use the picker before adding.
            </p>
          </>
        )}
        <div className="intake-actions">
          <button
            className="forge-btn-primary"
            disabled={!canAdd}
            onClick={add}
          >
            Add to brief
          </button>
          <a
            className="intake-text-link"
            href={`${base}skills/${skill}/references/${file}`}
            download={file}
          >
            <Download size={15} aria-hidden="true" /> Worksheet (.md)
          </a>
          <a
            className="intake-text-link"
            href={`${base}process-worksheets.pdf`}
            download="process-worksheets.pdf"
          >
            <Download size={15} aria-hidden="true" /> Fillable workbook (.pdf)
          </a>
        </div>
        <p role="status">{message}</p>
      </section>
    </>
  );
}
