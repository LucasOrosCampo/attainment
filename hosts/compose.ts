import type { AiProvider } from "@attainment/core/ai";
import { cardActions, type CardRepository } from "@attainment/core/cards";
import { examActions, type ExamRepository } from "@attainment/core/exams";
import { documentActions, type DocumentRepository, type PdfStorage, type PdfTextExtractor } from "@attainment/core/documents";
import { unitActions, type UnitRepository } from "@attainment/core/units";
import { createApi } from "@attainment/api";
import { createCategory, deleteCategory, updateCategory, listCategories, type CategoryRepository } from "@attainment/core/categories";
import { resolveUser, type UserRepository, type Identity } from "@attainment/core/identity";

export type Identify = (request: Request) => Identity | null | Promise<Identity | null>;

export function composeApi(
  repositories: {
    users: UserRepository; categories: CategoryRepository; units: UnitRepository;
    cards: CardRepository;
    exams: ExamRepository;
    documents: DocumentRepository; pdfs?: PdfStorage; extractor?: PdfTextExtractor;
  },
  identify: Identify,
  ai?: AiProvider,
  localAi?: Parameters<typeof createApi>[0]["localAi"],
) {
  const resolveIdentity = resolveUser(repositories.users);
  return createApi({
    ai, localAi,
    async resolveCurrentUser(request) {
      const identity = await identify(request);
      return identity ? resolveIdentity(identity) : null;
    },
    documents: repositories.pdfs && repositories.extractor
      ? documentActions(repositories.documents, repositories.pdfs, repositories.extractor) : undefined,
    cards: cardActions(repositories.cards, repositories.documents, ai),
    exams: examActions(repositories.exams, repositories.documents, ai),
    units: unitActions(repositories.units),
    createCategory: createCategory(repositories.categories),
    updateCategory: updateCategory(repositories.categories),
    deleteCategory: deleteCategory(repositories.categories),
    listCategories: listCategories(repositories.categories),
  });
}
