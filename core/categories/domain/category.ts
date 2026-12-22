export const categoryColors = ["teal", "blue", "violet", "rose", "orange", "green"] as const;
export const categoryIcons = [
  "book", "heart", "atom", "calculator", "globe", "flask",
  "brain", "code", "landmark", "languages", "music", "palette",
] as const;

export type CategoryDetails = {
  name: string;
  color: typeof categoryColors[number];
  icon: typeof categoryIcons[number];
};

export type Category = CategoryDetails & { id: string };

export function categoryDetails({ name, color, icon }: CategoryDetails): CategoryDetails | null {
  name = name.trim();
  if (!name || name.length > 100 || !categoryColors.includes(color) || !categoryIcons.includes(icon)) {
    return null;
  }
  return { name, color, icon };
}
