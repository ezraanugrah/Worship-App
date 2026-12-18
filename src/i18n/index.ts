/**
 * The operator screens are in Indonesian only. `t("Teks")` returns the text
 * as written, with `{name}` placeholders filled from `vars`.
 */
export function t(text: string, vars?: Record<string, string | number>) {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (all, name) =>
    name in vars ? String(vars[name]) : all,
  );
}
