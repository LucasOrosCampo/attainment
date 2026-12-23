import { generate, GenerationError, type AiProvider, type Exercise, type Selection } from "../ai/index.ts";
import type { DocumentRepository, DocumentScope } from "../documents/application/index.ts";

export type Question = {
  question: string; options: string[]; correct: number; explanation: string; page: number; quote: string;
};
export type Attempt = { id: string; answers: number[]; score: number; submitted: number };
export type Exam = { id: string; document: string; created: number; items: Question[]; selection: Selection };
export interface ExamRepository {
  index(ownerId: string): Promise<{ unitId: string; categoryId: string; title: string; category: string; total: number }[]>;
  list(scope: DocumentScope): Promise<(Exam & { attempts: Omit<Attempt, "answers">[] })[] | null>;
  find(scope: DocumentScope, id: string): Promise<Exam | null>;
  creation(scope: DocumentScope, id: string): Promise<Exam | "examDeleted" | null>;
  insert(scope: DocumentScope, id: string, selection: Selection, items: Question[]): Promise<void>;
  record(scope: DocumentScope, examId: string, attempt: Attempt): Promise<void>;
  result(scope: DocumentScope, examId: string, attemptId: string): Promise<Attempt | null>;
  remove(scope: DocumentScope, id: string): Promise<boolean>;
}

export function examActions(repo: ExamRepository, docs: DocumentRepository, ai?: AiProvider) {
  // Deduplicate chargeable work in this process. The primary key also guards the persisted result across processes.
  const generating = new Set<string>();
  return {
    list: repo.list, index: repo.index, remove: repo.remove,
    async create(scope: DocumentScope, id: string, selection: Selection, parse: Exercise<Question>["parse"], signal: AbortSignal) {
      const key = JSON.stringify([scope.ownerId, scope.unitId, id]);
      if (generating.has(key)) throw new GenerationError("busy");
      generating.add(key);
      try {
        let exam = await repo.creation(scope, id);
        if (!exam) {
          if (!ai) return "model";
          const items = await generate(docs, ai, scope, selection, {
            instruction: [
              "Añade question (pregunta de máximo 400 caracteres), options (lista de cuatro textos distintos de máximo 250 caracteres),",
              "correct (índice entero de la única opción correcta, de 0 a 3), explanation (explicación de máximo 800 caracteres).",
              "Usa distractores plausibles. No marques la respuesta en la pregunta ni en las opciones. No añadas otras propiedades.",
            ].join(" "),
            parse, key: item => item.question,
          }, signal);
          if (signal.aborted) throw new GenerationError("cancelled");
          await repo.insert(scope, id, selection, items);
          exam = await repo.creation(scope, id);
        }
        if (exam === "examDeleted") return exam;
        if (!exam || JSON.stringify(exam.selection) !== JSON.stringify(selection)) return "conflict";
        return exam;
      } finally {
        generating.delete(key);
      }
    },
    async submit(scope: DocumentScope, id: string, input: Pick<Attempt, "id" | "answers">) {
      const exam = await repo.find(scope, id);
      if (!exam) return null;
      if (exam.items.length !== input.answers.length) return "invalid";
      const score = exam.items.filter((item, index) => input.answers[index] === item.correct).length;
      await repo.record(scope, id, { ...input, score, submitted: Date.now() });
      const attempt = await repo.result(scope, id, input.id);
      if (!attempt || attempt.answers.some((answer, i) => answer !== input.answers[i])) return "conflict";
      return { ...attempt, items: exam.items };
    },
    async review(scope: DocumentScope, examId: string, attemptId: string) {
      const attempt = await repo.result(scope, examId, attemptId);
      const exam = attempt && await repo.find(scope, examId);
      return exam && attempt && { ...attempt, items: exam.items };
    },
  };
}
