export type Identity = { provider: string; subject: string };

export interface UserRepository {
  findId(identity: Identity): Promise<string | undefined>;
  insertIfAbsent(identity: Identity): Promise<void>;
}

export function resolveUser(users: UserRepository) {
  return async (identity: Identity) => {
    const existing = await users.findId(identity);
    if (existing) return existing;

    // A concurrent request may have won the insert. Read the persisted ID.
    await users.insertIfAbsent(identity);
    const id = await users.findId(identity);
    if (!id) throw new Error("Cannot resolve user");
    return id;
  };
}
