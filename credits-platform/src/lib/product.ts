import { refreshAdminSession } from "@/lib/auth";

export type TypeDocument = "CPF" | "CNPJ";

export interface ProductInput {
  code: string;
  label: string;
  enabled: boolean;
}

/** Fornecedor/integração do produto. Hoje todos são SPC. */
export type ProductType = "SPC" | (string & {});

export interface Product {
  code: string;
  name: string;
  type: ProductType;
  /** Inativo: some do menu dos clientes e as consultas são recusadas. */
  active: boolean;
  sortOrder: number;
  inputs: Partial<Record<TypeDocument, ProductInput[]>>;
}

const API_URL = import.meta.env.VITE_API_URL;
const TOKEN_KEY = "credits-platform-access-token";
const REFRESH_TOKEN_KEY = "credits-platform-refresh-token";

/** fetch com o token do admin; em 401 renova a sessão e tenta mais uma vez. */
async function adminFetch(path: string, init: RequestInit = {}) {
  const request = (accessToken: string) =>
    fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
        Authorization: `Bearer ${accessToken}`,
      },
    });

  let response = await request(localStorage.getItem(TOKEN_KEY) ?? "");

  if (response.status === 401) {
    const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);
    if (!refreshToken) {
      throw new Error("Sessão expirada. Faça login novamente.");
    }

    const tokens = await refreshAdminSession(refreshToken);
    localStorage.setItem(TOKEN_KEY, tokens.accessToken);
    localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken);
    response = await request(tokens.accessToken);
  }

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.message || "Não foi possível completar a operação.");
  }

  return data;
}

export async function listProducts(): Promise<Product[]> {
  const data = await adminFetch("/api/admin/products");
  return data.products ?? [];
}

export async function updateProductInputs(
  code: string,
  typeDocument: TypeDocument,
  enabledInputs: string[],
): Promise<Product> {
  const data = await adminFetch(`/api/admin/products/${code}/inputs`, {
    method: "PUT",
    body: JSON.stringify({ typeDocument, enabledInputs }),
  });
  return data.product;
}

export async function updateProduct(
  code: string,
  data: { name?: string; active?: boolean },
): Promise<Product> {
  const response = await adminFetch(`/api/admin/products/${code}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
  return response.product;
}

/** Envia todos os códigos na nova ordem de exibição. */
export async function reorderProducts(codes: string[]) {
  await adminFetch("/api/admin/products/order", {
    method: "PUT",
    body: JSON.stringify({ codes }),
  });
}

