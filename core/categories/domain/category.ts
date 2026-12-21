export type Category = { id: string; name: string };

export function categoryName(input: string): string | null {
  const name = input.trim();
  return name.length >= 1 && name.length <= 100 ? name : null;
}
