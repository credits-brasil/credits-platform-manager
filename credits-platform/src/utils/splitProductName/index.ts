export type ProductRef = { code: string; name: string };

/**
 * Nomes conhecidos dos produtos, conferidos nesta ordem ("SPC MIX MAIS" antes de "SPC MAIS").
 * Copiado/adaptado de credits-platform (src/utils/findResultProductCode).
 */
const PRODUCT_NAME_PATTERNS: Array<[string, string]> = [
  ["SPC MIX MAIS", "323"],
  ["SPC RELATORIO", "337"],
  ["SPC POSITIVO INTERMEDIARIO", "629"],
  ["SPC AVANCADA", "668"],
  ["SPC MAXI", "325"],
  ["SPC MAIS", "695"],
];

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

/**
 * Separa o `product_name` gravado na consulta em código e nome.
 * Aceita "695 SPC MAIS", "695 - SPC Mais" ou só o nome ("SPC Positivo Intermediário PJ"):
 * nesse caso o código vem da lista de produtos da API e, por fim, dos nomes conhecidos.
 */
export function splitProductName(productName: string | null | undefined, products: ProductRef[] = []): ProductRef {
  const raw = (productName ?? "").trim();
  if (!raw) return { code: "", name: "" };

  const prefixed = raw.match(/^(\d+)\s*[-–:]?\s*(.*)$/);
  if (prefixed) {
    const [, code, rest] = prefixed;
    const name = rest.trim() || products.find((product) => product.code === code)?.name || "";
    return { code, name };
  }

  const normalized = normalize(raw);
  const byName = products.find((product) => normalize(product.name) === normalized);
  if (byName) return { code: byName.code, name: raw };

  const pattern = PRODUCT_NAME_PATTERNS.find(([value]) => normalized.includes(value));
  return { code: pattern ? pattern[1] : "", name: raw };
}
