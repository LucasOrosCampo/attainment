import type { StudyCard } from "@attainment/contracts/cards";

function plain(text: string) {
  return text.replace(/[\t\r\n]+/g, " ").trim();
}

function field(value: string) {
  return '"' + plain(value).replaceAll('"', '""') + '"';
}

export function ankiText(cards: Pick<StudyCard, "front" | "back" | "page" | "document" | "id" | "quote">[], title: string) {
  return [
    "#separator:tab", "#html:false", "#notetype:Basic", "#deck:Attainment::" + plain(title),
    ...cards.map(c => field(c.front) + "\t" + field(c.page ? c.back + " (" + c.document + ", pág. " + c.page + ")" : c.back)),
  ].join("\n");
}

export function downloadDeck(cards: StudyCard[], title: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([ankiText(cards, title)], { type: "text/plain;charset=utf-8" }));
  link.download = "attainment-anki.txt";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
