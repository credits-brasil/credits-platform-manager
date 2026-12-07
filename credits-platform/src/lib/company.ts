export type CompanyStatus = "ACTIVE" | "INACTIVE" | "DELETED";

/** Insumos habilitados para a empresa, por produto e tipo de documento: { "325": { "CPF": ["78"] } }. */
export type CompanyEnabledInputs = Record<string, Partial<Record<"CPF" | "CNPJ", string[]>>>;

/** Degustação de um produto: período (datas AAAA-MM-DD, inclusivas) e máximo de consultas nele. */
export interface ProductTrial {
  startsAt: string;
  endsAt: string;
  maxConsultations: number;
}

export type CompanyProductTrials = Record<string, ProductTrial>;

export interface Company {
  id: string;
  cnpj: string;
  name: string;
  operator_SPC: string | null;
  operator_SPC_password: string | null;
  limit_consults_daily: number;
  limit_consults_monthly: number;
  products: string[];
  enabledInputs?: CompanyEnabledInputs;
  productTrials?: CompanyProductTrials;
  status: CompanyStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CompanyCreatePayload {
  cnpj: string;
  name: string;
  operator_SPC?: string;
  operator_SPC_password?: string;
  limit_consults_daily?: number;
  limit_consults_monthly?: number;
  products: string[];
  enabledInputs?: CompanyEnabledInputs;
  productTrials?: CompanyProductTrials;
}

export type CompanyUpdatePayload = Partial<CompanyCreatePayload> & {
  status?: "ACTIVE" | "INACTIVE";
};

const API_URL = import.meta.env.VITE_API_URL

async function handleResponse<T>(response: Response): Promise<T> {
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data?.message || "Não foi possível completar a operação.");
  }

  return data;
}

export async function listCompanies(search?: string): Promise<Company[]> {
  const query = search?.trim();
  const url = new URL(`${API_URL}/api/companies`);

  if (query) {
    url.searchParams.set("q", query);
  }

  const response = await fetch(url.toString());
  const data = await handleResponse<{ companies: Company[] }>(response);

  return data.companies;
}

export async function createCompany(
  payload: CompanyCreatePayload,
): Promise<Company> {
  const response = await fetch(`${API_URL}/api/company`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await handleResponse<{ company: Company }>(response);

  return data.company;
}

export async function updateCompany(
  id: string,
  payload: CompanyUpdatePayload,
): Promise<Company> {
  const response = await fetch(`${API_URL}/api/company/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await handleResponse<{ company: Company }>(response);

  return data.company;
}

export async function toggleCompanyStatus(id: string): Promise<Company> {
  const response = await fetch(`${API_URL}/api/company/${id}/status`, {
    method: "PATCH",
  });
  const data = await handleResponse<{ company: Company }>(response);

  return data.company;
}

export async function deleteCompany(id: string): Promise<Company> {
  const response = await fetch(`${API_URL}/api/company/${id}`, {
    method: "DELETE",
  });
  const data = await handleResponse<{ company: Company }>(response);

  return data.company;
}
