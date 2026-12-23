import { resultDto, submitExam } from "@attainment/contracts/exams";
import { progressKeys, readProgress, writeProgress } from "./local-progress.ts";
import { request, StudyRequestError } from "./study-http.ts";

export type ExamSubmission = Readonly<{ id: string; answers: readonly number[] }>;

const prefix = (path: string) => "attainment:exam-submission:" + path + "/";
const storedKey = (path: string, id: string) => prefix(path) + id;
const pending = new Map<string, ExamSubmission>();

export function rememberExamSubmission(path: string, submission: ExamSubmission) {
  const key = storedKey(path, submission.id);
  pending.set(key, submission);
  return writeProgress(key, submission);
}

export function pendingExamSubmissions(path: string, questions: number) {
  const start = prefix(path);
  const keys = new Set([...progressKeys(start), ...pending.keys()].filter(key => key.startsWith(start)));
  return [...keys].flatMap(key => {
    const saved = submitExam.safeParse(pending.get(key) ?? readProgress(key));
    return saved.success && saved.data.answers.length === questions && key === storedKey(path, saved.data.id)
      ? [saved.data] : [];
  });
}

export function forgetExamSubmission(path: string, id: string) {
  const key = storedKey(path, id);
  pending.delete(key);
  writeProgress(key, undefined);
}

async function attemptRequest(url: string, method: "GET" | "POST", data?: ExamSubmission) {
  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(), 10_000);
  try {
    return resultDto.parse(await request(url, method, data, controller.signal));
  } finally {
    clearTimeout(deadline);
  }
}

export async function finishExamSubmission(path: string, submission: ExamSubmission, recover: boolean) {
  async function find() {
    try {
      return await attemptRequest(path + "/" + encodeURIComponent(submission.id), "GET");
    } catch (error) {
      if (error instanceof StudyRequestError && error.status === 404) return null;
      throw error;
    }
  }

  if (recover) {
    const saved = await find();
    if (saved) return saved;
  }

  try {
    return await attemptRequest(path, "POST", submission);
  } catch (error) {
    const saved = await find();
    if (saved) return saved;
    throw error;
  }
}
