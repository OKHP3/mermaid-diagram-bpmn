import { useState } from "react";
import { Link } from "wouter";
import { ArrowRight, Copy, Download, Printer } from "lucide-react";
import { BPMN_EXAMPLES } from "@/lib/bpmn-examples";
import { BpmnRenderer } from "@/lib/bpmn-renderer";
import taskList from "../../../docs/guide/agent-tasks.json";
import referenceUrl from "../../../docs/guide/agents.md?url";
import { ThemeBuilderLink } from "@/components/ThemeBuilderLink";
import "../styles/user-guide.css";
import { usePageTitle } from "@/hooks/usePageTitle";

const docs = "https://github.com/OKHP3/mermaid-diagram-bpmn/blob/main/docs/guide";
const lessons = [
  {
    example: "02-gateway", label: "A decision", accent: ["t3"],
    question: "What if the manager says no?",
    answer: "Follow the diamond marked X. Approval leads to Issue Purchase Order. The slash on the other arrow marks the default path to Notify Rejection. Only one path is taken.",
    line: 'g1 ==> t3: "no"',
    check: "A request is still waiting. Should it count as rejected? When is the decision final?",
  },
  {
    example: "05-parallel", label: "Parallel work", accent: ["t1", "t2"],
    question: "Can the process finish after one job?",
    answer: "The first plus sign starts both jobs. The second waits for the background job and the notification. Both paths must finish before Complete.",
    line: 'and g2 "Join"',
    check: "The background job finished but the notification failed. Who retries it, and what has to happen before the work can close?",
  },
  {
    example: "03-pool-lane", label: "A handoff", accent: ["t5", "t3"],
    question: "Does sending an order prove it arrived?",
    answer: "The buyer sends a purchase order (PO). The dashed arrow crosses to the supplier, who receives and acknowledges it. PO Sent and PO Acknowledged are separate outcomes.",
    line: "t5 ~~> t3",
    check: "Where is the evidence that the buyer received an acknowledgment? The drawing shows no message back. Ask before adding one.",
  },
] as const;

function DiagramLesson({ lesson }: { lesson: (typeof lessons)[number] }) {
  const [fit, setFit] = useState(false);
  const example = BPMN_EXAMPLES.find(item => item.id === lesson.example)!;
  return (
    <figure>
      <div className="guide-size">
        <button type="button" onClick={() => setFit(!fit)}>{fit ? "Enlarge labels" : "Fit whole diagram"}</button>
        {!fit && <span>Scroll across to follow the arrows.</span>}
      </div>
      <div className="guide-canvas" tabIndex={0} role="region" aria-label="Process drawing">
        <div className={fit ? "" : lesson.example === "03-pool-lane" ? "min-w-[900px]" : "min-w-[725px]"}>
          <BpmnRenderer source={example.source} accentNodeIds={[...lesson.accent]} />
        </div>
      </div>
      <figcaption>
        <div>
          <h3>{lesson.question}</h3>
          <p>{lesson.answer}</p>
          <code className="guide-line">{lesson.line}</code>
          <p><strong>Ask the owner</strong> · {lesson.check}</p>
        </div>
        <Link className="forge-btn-outline" href={`/playground?example=${example.id}&view=split`}>
          Open in Workbench <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </figcaption>
      <details className="guide-source">
        <summary>Source for {example.name}</summary>
        <pre>{example.source.trim()}</pre>
      </details>
    </figure>
  );
}

function DiagramExplorer() {
  const [selected, select] = useState<(typeof lessons)[number]>(lessons[0]);
  return (
    <section className="guide-lesson" aria-label="Read a diagram">
      <h2 className="sr-only">Read a diagram</h2>
      <div className="guide-options" role="group" aria-label="Choose a diagram lesson">
        {lessons.map(item => (
          <button key={item.example} type="button" aria-pressed={item === selected} onClick={() => select(item)}>
            {item.label}
          </button>
        ))}
      </div>
      <div>
        {lessons.map(item => (
          <div key={item.example} className={item === selected ? "" : "guide-print"}>
            <h2 className="guide-print">{item.label}</h2>
            <DiagramLesson lesson={item} />
          </div>
        ))}
      </div>
    </section>
  );
}

const tasksUrl = `data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(taskList, null, 2))}`;

function AgentRequests() {
  const [task, setTask] = useState(taskList.tasks[0]);
  const [notice, setNotice] = useState("");
  const request = task.request + " " + taskList.rules;
  async function copy() {
    try {
      await navigator.clipboard.writeText(request);
      setNotice("Request copied. Attach only the material you intend to share.");
    } catch {
      setNotice("Select the request above and copy it manually.");
    }
  }
  return (
    <div className="guide-requests">
      <label htmlFor="guide-task">What should your agent do?</label>
      <select id="guide-task" value={task.id} onChange={event => {
        setTask(taskList.tasks.find(item => item.id === event.target.value)!);
        setNotice("");
      }}>
        {taskList.tasks.map(item => <option value={item.id} key={item.id}>{item.label}</option>)}
      </select>
      <div aria-live="polite">
        <p><strong>Provide</strong> · {task.input}</p>
        <blockquote>{request}</blockquote>
        <p><strong>Expect</strong> · {task.result}</p>
      </div>
      <div className="flex flex-wrap gap-3 mt-5 items-center">
        <button type="button" className="forge-btn-outline" onClick={copy}><Copy size={16} aria-hidden="true" /> Copy request</button>
        <a href={referenceUrl} download="agents.md" className="guide-link"><Download size={16} aria-hidden="true" /> Agent reference</a>
        <a href={tasksUrl} download="agent-tasks.json" className="guide-link">All tasks (JSON)</a>
      </div>
      <div role="status">{notice}</div>
    </div>
  );
}

export default function UserGuide() {
  usePageTitle("User guide");
  return (
    <article className="user-guide">
      <header>
        <div className="flex flex-wrap justify-between items-center gap-2">
          <p className="workbench-eyebrow">BPMN for Mermaid / User guide</p>
          <button type="button" className="guide-link text-sm font-semibold" onClick={() => window.print()}>
            <Printer size={16} aria-hidden="true" /> Print guide
          </button>
        </div>
        <h1>Read your first process diagram</h1>
        <p className="guide-intro">Start at the thin circle. Follow the arrows through the work to a thick circle. At each decision, check what happens when the answer is no.</p>
        <p className="guide-print">Open the app at <a href="https://okhp3.github.io/mermaid-diagram-bpmn/">okhp3.github.io/mermaid-diagram-bpmn</a>.</p>
        <nav aria-label="On this page">
          <a href="#draw">Edit a diagram</a>
          <a href="#capture">Start from notes</a>
          <a href="#agent">Ask an agent</a>
          <a href="#keep">Save and share</a>
          <a href="#help">Get help</a>
        </nav>
      </header>
      <DiagramExplorer />

      <section id="draw">
        <h2>Make your first edit</h2>
        <ol>
          <li><Link href="/playground?example=02-gateway&view=split">Open Gateway decision in Split view</Link>. The source is editable text. The picture follows it. On a phone, switch between <strong>Source</strong> and <strong>Diagram</strong>.</li>
          <li>Find <code>task:user t1 "Review Request"</code>. Change only the words inside the quotes to <strong>Check purchase request</strong>. Keep <code>t1</code> so the arrows still point to the same task.</li>
          <li>Read both endings aloud. Only approval should lead to <strong>Order Issued</strong>. A diagram can draw correctly and still describe the wrong rule.</li>
          <li>Choose <strong>.mmd</strong> to keep editable text and <strong>SVG</strong> for a picture. Try the <Link href="/dsl">syntax reference</Link> when you need a new shape.</li>
        </ol>
      </section>

      <section id="capture">
        <h2>Start from notes or a meeting</h2>
        <p>Use a brief for what you already know. Use a session when a reviewer needs to trace a change back to the speaker’s words. Both let you work with an external agent.</p>
        <ol className="guide-flow" aria-label="Who does what">
          <li><span>You</span>Choose evidence</li>
          <li><span>Browser</span>Package a task</li>
          <li><span>Your agent</span>Propose changes</li>
          <li><span>You</span>Check each claim</li>
        </ol>
        <details>
          <summary>I have a brief or a list of steps</summary>
          <ol>
            <li>Open <Link href="/intake">Guided intake</Link>. Try <strong>Use purchase starter</strong> or enter your own trigger, owner, scope and outcomes. Mark unknown rules as questions.</li>
            <li>Open <strong>Worksheets</strong> to interview a role, track a disputed fact, check readiness or choose a diagram. Use <strong>Add to brief</strong> to keep a note.</li>
            <li>In <strong>People &amp; steps</strong>, check the order, owners and exceptions. In <strong>Agent handoff</strong>, choose your environment and <strong>Download agent handoff</strong>.</li>
            <li>Review and extract the ZIP. Give the folder to your agent and ask it to follow <code>HANDOFF.md</code>. It runs outside the browser.</li>
            <li>In <strong>Review result</strong>, import <code>process-bundle.json</code> for the whole brief or <code>diagram.mmd</code> for source only. Check the preview before <strong>Apply imported copy</strong>.</li>
            <li>Check unresolved questions with the process owner. Record only an actual review. Choose <strong>Download this version</strong> to keep the bundle.</li>
          </ol>
        </details>
        <details>
          <summary>I have a transcript and need evidence for changes</summary>
          <ol>
            <li>Open <Link href="/sessions">Transcript sessions</Link>. Remove sensitive lines before adding a revision in <strong>Sources</strong>. Verify speaker names and whether the transcript is complete.</li>
            <li>In <strong>Activations</strong>, choose <strong>Build draft</strong>. Check the full source revision, speaker mappings and brief before agreeing to include them. Select <strong>Download session handoff</strong>.</li>
            <li>Extract the folder. Ask your agent to follow <code>SESSION-TASK.md</code>. In <strong>Evidence review</strong>, import <code>session-result.json</code> into the original session and select <strong>Keep candidate for review</strong>.</li>
            <li>Compare each proposed fact with the cited passage. Enter your name or role and a note. Accept, reject or keep it unresolved. Apply only after all changes are accepted. For stale or disputed results, use <strong>Create fresh retry</strong>.</li>
            <li>Choose <strong>Save session</strong> before closing or refreshing the tab. A compatible process bundle omits the transcript and claim reviews.</li>
          </ol>
        </details>
        <p>For a complete worked example, follow <Link href="/walkthrough/purchase-approval">purchase approval</Link>. To use skills directly, visit <Link href="/skills">Process skills</Link>.</p>
      </section>

      <section id="agent">
        <h2>Give your agent one request</h2>
        <p>Choose a task and copy the request into your own agent. The <a href={`${docs}/agents.md`}>agent reference</a> includes the diagram grammar and a checked example. The guide copies only the request.</p>
        <AgentRequests />
        <div className="guide-print">
          <p><strong>For every request</strong> · {taskList.rules} Review any sensitive material before sharing it.</p>
          {taskList.tasks.map(item => (
            <div key={item.id} className="guide-print-task">
              <h3>{item.label}</h3>
              <p>{item.input}</p>
              <blockquote>{item.request}</blockquote>
            </div>
          ))}
        </div>
      </section>

      <section id="keep">
        <h2>Keep the right file</h2>
        <dl>
          <dt>Edit later</dt><dd><strong>.mmd</strong> saves source. Paste the file’s text into <strong>Source</strong> to reopen it. <strong>Recover saved work</strong> offers local copies when browser storage is available.</dd>
          <dt>Change the colors</dt><dd>Copy your source and open <ThemeBuilderLink />. Choose <strong>Paste next diagram</strong>, paste, pick a palette and choose <strong>Copy code</strong>. It can’t preview a process map, but the colors carry over. Then open <strong>Source</strong> here and paste over the text. The drawing and the <strong>SVG</strong> use those colors.</dd>
          <dt>Send a picture</dt><dd><strong>SVG</strong> saves the drawing. <strong>Text</strong> copies a drawing for chat or a terminal. Use either when the reader’s Mermaid host lacks the BPMN plugin.</dd>
          <dt>Share a link</dt><dd><strong>Share</strong> includes diagram source in the URL. The link opens at the page and level you are looking at, so <a href={`${docs}/levels.md`}>each reader can have one</a>. Workbench edits can also put source in browser history. Remove sensitive details first. See <Link href="/privacy">Privacy</Link>.</dd>
          <dt>Keep evidence</dt><dd>Download the intake bundle for the brief and diagram. Save the complete session separately for passages and reviews. Keep these files private.</dd>
        </dl>
      </section>
      <section id="help">
        <h2>When something looks wrong</h2>
        <p><strong>The picture stopped changing.</strong> The canvas can show the last valid version. Select the first reported line, fix the text and check warnings again before exporting.</p>
        <p><strong>A file won’t import.</strong> Unzip it first. Bring the bundle or source to Guided intake. Bring a session result to the matching session. A fresh task is safer than changing identifiers.</p>
        <p><strong>Another tool rejects the diagram.</strong> This descriptive subset uses a <Link href="/plugin">Mermaid plugin</Link>. It does not execute work or exchange BPMN XML. Try the <Link href="/mermaid-host-demo">host demo</Link>.</p>
        <p>Read the <a href={`${docs}/workbench.md`}>step-by-step handbook</a>, <a href={`${docs}/writing-diagrams.md`}>illustrated notation guide</a> or <a href={`${docs}/troubleshooting.md`}>troubleshooting reference</a>.</p>
        <aside>
          <h3>Before you share</h3>
          <ul className="list-disc pl-5 mt-3">
            <li>Can the person doing the work trace a normal case and an exception?</li>
            <li>Can they point to the evidence for the decision, owner and outcome?</li>
            <li>Have you separated proposed changes from what happens today?</li>
            <li>Does the recipient need the source, the picture or the full review record?</li>
          </ul>
        </aside>
      </section>
    </article>
  );
}
