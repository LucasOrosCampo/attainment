import { resultDto } from "@attainment/contracts/exams";
import { request, StudyRequestError } from "./study-http.ts";

export type ExamSubmission = Readonly<{ id: string; answers: readonly number[] }>;

export async function finishExamSubmission(path: string, submission: ExamSubmission, recover: boolean) {
  async function find() {
    try {
      return resultDto.parse(await request(path + "/" + encodeURIComponent(submission.id)));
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
    return resultDto.parse(await request(path, "POST", submission));
  } catch (error) {
    const saved = await find();
    if (saved) return saved;
    throw error;
  }
}
