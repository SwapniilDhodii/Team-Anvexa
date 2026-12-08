import { buildQuestionsText } from "../engine/brief";
import type { Question } from "../engine/types";
import { CopyButton } from "./CopyButton";

interface QuestionListProps {
  greeting: string;
  questions: Question[];
  onChangeGreeting: (nextGreeting: string) => void;
  onChangeQuestion: (id: string, nextText: string) => void;
}

function computeQuestionRows(text: string): number {
  return Math.min(4, Math.max(1, Math.ceil(text.length / 56)));
}

export function QuestionList({
  greeting,
  questions,
  onChangeGreeting,
  onChangeQuestion
}: QuestionListProps) {
  const copyText = buildQuestionsText(questions, greeting);

  return (
    <section className="output-panel" aria-labelledby="questions-heading">
      <div className="panel-header-row">
        <div>
          <h2 id="questions-heading" className="panel-title">
            Client questions (max 7)
          </h2>
          <p className="helper-note helper-note-tight">
            Ordered by fixed project-brief priority for Unclear or Missing points.
          </p>
        </div>
        <CopyButton text={copyText} label="Copy questions" buttonId="copy-questions-btn" />
      </div>

      <div className="question-row">
        <label htmlFor="questions-greeting" className="small-label">
          Greeting line
        </label>
        <textarea
          id="questions-greeting"
          rows={computeQuestionRows(greeting)}
          className="text-input question-textarea"
          value={greeting}
          onChange={(e) => onChangeGreeting(e.target.value)}
        />
      </div>

      {questions.length === 0 ? (
        <p className="empty-note">No open questions needed.</p>
      ) : (
        <ol className="question-items">
          {questions.map((q) => (
            <li key={q.id} className="question-row">
              <label htmlFor={`question-input-${q.id}`} className="small-label">
                {q.id} ({q.decision})
              </label>
              <textarea
                id={`question-input-${q.id}`}
                rows={computeQuestionRows(q.text)}
                className="text-input question-textarea"
                value={q.text}
                onChange={(e) => onChangeQuestion(q.id, e.target.value)}
              />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
