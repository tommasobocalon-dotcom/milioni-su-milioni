/** Regole delle password. Le password le salva Supabase Auth (bcrypt), qui solo i limiti che mostriamo nel modulo. */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

/** Regole della password nuova; null se va bene. */
export function passwordProblem(password: string): string | null {
  if (password.length < PASSWORD_MIN) return `La password deve avere almeno ${PASSWORD_MIN} caratteri`;
  if (password.length > PASSWORD_MAX) return `La password può avere al massimo ${PASSWORD_MAX} caratteri`;
  if (!password.trim()) return "La password non può essere fatta solo di spazi";
  return null;
}
