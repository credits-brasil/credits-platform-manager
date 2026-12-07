import { useEffect, useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Loader2, Pencil, Plus, Search, ShieldCheck, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
} from "@/components/ui/command";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { InputComponent } from "@/components";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { listCompanies, type CompanyEnabledInputs } from "@/lib/company";
import { listProducts, type TypeDocument } from "@/lib/product";
import { formatCpf } from "@/utils/formatCPF";
import { formatCnpj } from "@/utils/formatCNPJ";
import { formatPhone } from "@/utils/formatPhone";
import { validateCPF } from "@/utils/validateCPF";

const API_URL = import.meta.env.VITE_API_URL;
const DOC_TYPES: TypeDocument[] = ["CPF", "CNPJ"];

type OperatorRole = "ADMIN" | "OPERATOR";
type OperatorCompanyStatus = "ACTIVE" | "INACTIVE" | "DELETED";

type CompanyRelation = {
  id: string;
  name: string;
  cnpj: string;
  role?: OperatorRole;
  companyStatus?: "ACTIVE" | "INACTIVE";
};

type CompanyOperator = {
  id: string;
  companyId: string;
  operatorId: string;
  role: OperatorRole;
  status: OperatorCompanyStatus;
  products?: string[];
  enabledInputs?: CompanyEnabledInputs;
  createdAt: string;
  updatedAt: string;
  operator: {
    id: string;
    user?: string;
    name: string;
    cpf: string;
    email: string;
    phone: string;
    password?: string;
    firstAccess?: boolean;
    createdAt: string;
    updatedAt: string;
  };
  company: {
    id: string;
    name: string;
    cnpj: string;
    status: "ACTIVE" | "INACTIVE" | "DELETED";
  };
};

type UserListItem = {
  id: string;
  user?: string | null;
  name: string;
  cpf: string;
  email?: string | null;
  phone: string;
  firstAccess?: boolean;
  createdAt: string;
  updatedAt: string;
  companies: Array<{
    id: string;
    role: OperatorRole;
    status: OperatorCompanyStatus;
    products?: string[];
    enabledInputs?: CompanyEnabledInputs;
    createdAt: string;
    updatedAt: string;
    company: {
      id: string;
      name: string;
      cnpj: string;
      status: "ACTIVE" | "INACTIVE" | "DELETED";
    };
  }>;
};

type OperatorFormState = {
  user: string;
  name: string;
  cpf: string;
  email: string;
  phone: string;
  role: OperatorRole;
};

type OperatorPayload = Record<string, string | string[] | CompanyEnabledInputs>;

const generateRandomUserCode = () => String(Math.floor(10000000 + Math.random() * 90000000));

const formatDateTime = (value?: string | null) => {
  if (!value) return "-";

  return new Date(value).toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  });
};

const EMPTY_FORM_STATE: OperatorFormState = {
  user: "",
  name: "",
  cpf: "",
  email: "",
  phone: "",
  role: "OPERATOR",
};

const normalizeOperatorRole = (role?: string): OperatorRole => {
  if (role === "ADMIN") return "ADMIN";
  return "OPERATOR";
};

const ROLE_LABEL: Record<OperatorRole, string> = {
  ADMIN: "Administrador",
  OPERATOR: "Operador",
};

const OPERATOR_STATUS_LABEL: Record<OperatorCompanyStatus, string> = {
  ACTIVE: "Ativo",
  INACTIVE: "Inativo",
  DELETED: "Excluído",
};

const OPERATOR_STATUS_VARIANT: Record<OperatorCompanyStatus, "default" | "secondary"> = {
  ACTIVE: "default",
  INACTIVE: "secondary",
  DELETED: "secondary",
};

async function listCompanyOperators(companyId: string): Promise<CompanyOperator[]> {
  const response = await fetch(`${API_URL}/api/company/${companyId}/users`);

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload?.message || "Não foi possível carregar os usuários.");
  }

  const payload = await response.json();
  return payload.users ?? [];
}

async function listAllUsers(): Promise<UserListItem[]> {
  const response = await fetch(`${API_URL}/api/users`);

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload?.message || "Não foi possível carregar os usuários.");
  }

  const payload = await response.json();
  return payload.users ?? [];
}

function flattenUserCompanies(users: UserListItem[]): CompanyOperator[] {
  return users.flatMap((user) => {
    if (!user.companies?.length) {
      return [];
    }

    return user.companies.map((companyLink) => ({
      id: companyLink.id,
      companyId: companyLink.company.id,
      operatorId: user.id,
      role: normalizeOperatorRole(companyLink.role),
      status: companyLink.status ?? "ACTIVE",
      products: companyLink.products ?? [],
      enabledInputs: companyLink.enabledInputs ?? {},
      createdAt: companyLink.createdAt ?? "",
      updatedAt: companyLink.updatedAt ?? "",
      operator: {
        id: user.id,
        user: user.user ?? "",
        name: user.name,
        cpf: user.cpf,
        email: user.email ?? "",
        phone: user.phone,
        firstAccess: user.firstAccess ?? true,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
      company: companyLink.company,
    }));
  });
}

async function createCompanyOperator(companyId: string, payload: OperatorPayload) {
  const response = await fetch(`${API_URL}/api/company/${companyId}/users`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data?.message || "Não foi possível criar o usuário.");
  }

  return data.companyUser;
}

async function updateCompanyOperator(companyId: string, id: string, payload: OperatorPayload) {
  const response = await fetch(`${API_URL}/api/company/${companyId}/users/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data?.message || "Não foi possível atualizar o usuário.");
  }

  return data.companyUser;
}

async function deleteCompanyOperator(companyId: string, id: string) {
  const response = await fetch(`${API_URL}/api/company/${companyId}/users/${id}`, {
    method: "DELETE",
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data?.message || "Não foi possível inativar o usuário.");
  }

  return data.companyUser;
}

function CompanyMultiSelect({
  options,
  value,
  onChange,
}: {
  options: Array<{ id: string; name: string }>;
  value: string[];
  onChange: (nextValue: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const selectedCompanies = options.filter((company) => value.includes(company.id));
  const filteredCompanies = options.filter((company) =>
    company.name.toLowerCase().includes(search.toLowerCase()),
  );

  const toggleCompany = (companyId: string) => {
    onChange(
      value.includes(companyId)
        ? value.filter((id) => id !== companyId)
        : [...value, companyId],
    );
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="flex min-h-12 w-full justify-start rounded-lg px-3 py-2 text-left"
        >
          <div className="flex w-full flex-wrap items-center gap-2">
            {selectedCompanies.length > 0 ? (
              selectedCompanies.map((company) => (
                <Badge
                  key={company.id}
                  variant="secondary"
                  className="flex items-center gap-1 rounded-full px-2 py-1"
                >
                  <span>{company.name}</span>
                  <button
                    type="button"
                    className="ml-1 text-xs text-muted-foreground hover:text-foreground"
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      toggleCompany(company.id);
                    }}
                  >
                    ×
                  </button>
                </Badge>
              ))
            ) : (
              <span className="text-sm text-muted-foreground">Selecione as empresas</span>
            )}
          </div>
        </Button>
      </PopoverTrigger>

      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
        <Command>
          <CommandInput
            value={search}
            onValueChange={setSearch}
            placeholder="Buscar empresa..."
          />
          <CommandEmpty>Nenhuma empresa encontrada.</CommandEmpty>
          <CommandGroup>
            {filteredCompanies.map((company) => {
              const isSelected = value.includes(company.id);

              return (
                <CommandItem
                  key={company.id}
                  value={company.name}
                  onSelect={() => {
                    toggleCompany(company.id);
                  }}
                  className="flex items-center justify-between gap-2"
                >
                  <span>{company.name}</span>
                  {isSelected && <span className="text-xs text-primary">Selecionado</span>}
                </CommandItem>
              );
            })}
          </CommandGroup>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export default function UsersPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [selectedCompany, setSelectedCompany] = useState<CompanyRelation | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editingOperator, setEditingOperator] = useState<CompanyOperator | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CompanyOperator | null>(null);
  const [search, setSearch] = useState("");
  const [companyFilter, setCompanyFilter] = useState<string>("ALL");
  const [selectedCompanyIds, setSelectedCompanyIds] = useState<string[]>([]);
  const [formState, setFormState] = useState<OperatorFormState>(EMPTY_FORM_STATE);
  // Produtos marcados para o usuário. Cada empresa recebe só os que ela mesma libera.
  const [selectedProducts, setSelectedProducts] = useState<string[]>([]);
  // Insumos escolhidos por produto; produto sem chave = todos os que as empresas habilitam.
  const [selectedInputs, setSelectedInputs] = useState<CompanyEnabledInputs>({});
  const [expandedProduct, setExpandedProduct] = useState<string | null>(null);

  useEffect(() => {
    const storedCompany = localStorage.getItem("credits-platform-selected-company");
    if (!storedCompany) {
      setSelectedCompany(null);
      return;
    }

    try {
      const parsed = JSON.parse(storedCompany) as CompanyRelation;
      setSelectedCompany(parsed);
    } catch {
      setSelectedCompany(null);
    }
  }, []);

  useEffect(() => {
    const handleStorage = () => {
      const storedCompany = localStorage.getItem("credits-platform-selected-company");
      if (!storedCompany) {
        setSelectedCompany(null);
        return;
      }

      try {
        const parsed = JSON.parse(storedCompany) as CompanyRelation;
        setSelectedCompany(parsed);
      } catch {
        setSelectedCompany(null);
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const sessionUser = useMemo(() => {
    try {
      const storedUser = localStorage.getItem("credits-platform-auth-user");
      return storedUser ? (JSON.parse(storedUser) as { id?: string; companies?: CompanyRelation[] }) : null;
    } catch {
      return null;
    }
  }, [selectedCompany]);

  const loggedOperatorId = sessionUser?.id ?? null;
  const hasCompanyAccessList = Boolean(sessionUser?.companies?.length);
  const selectedCompanyRole =
    sessionUser?.companies?.find((company) => company.id === selectedCompany?.id)?.role ??
    (hasCompanyAccessList ? "OPERATOR" : "ADMIN");
  const isAdminForSelectedCompany = selectedCompanyRole === "ADMIN";
  const canManageCompany = (companyId: string) => {
    if (!sessionUser?.companies || !sessionUser.companies.length) {
      return true;
    }

    return sessionUser.companies.some((company) => company.id === companyId && company.role === "ADMIN");
  };

  const {
    data: operators = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["all-users"],
    queryFn: async () => {
      const users = await listAllUsers();
      return flattenUserCompanies(users);
    },
    enabled: !!sessionUser,
  });

  const normalizedOperators = useMemo<CompanyOperator[]>(
    () =>
      (operators as any[]).map((operator) => ({
        ...operator,
        companyId: operator.companyId ?? operator.company?.id ?? "",
        operatorId: operator.userId ?? operator.operatorId ?? operator.user?.id ?? operator.operator?.id ?? "",
        operator: operator.user ?? operator.operator ?? {
          id: "",
          user: "",
          name: "-",
          cpf: "-",
          email: "-",
          phone: "-",
          createdAt: "",
          updatedAt: "",
        },
        company:
          operator.company ?? {
            id: "",
            name: "-",
            cnpj: "-",
            status: "ACTIVE",
          },
      })),
    [operators],
  );

  const {
    data: companyOptions = [],
  } = useQuery({
    queryKey: ["companies"],
    queryFn: () => listCompanies(),
  });

  const { data: allProducts = [] } = useQuery({
    queryKey: ["products"],
    queryFn: listProducts,
  });

  const companyProductsById = useMemo(
    () => new Map(companyOptions.map((company) => [company.id, company.products ?? []])),
    [companyOptions],
  );
  // Produtos liberados em pelo menos uma das empresas selecionadas.
  const availableProducts = allProducts.filter((product) =>
    selectedCompanyIds.some((companyId) => companyProductsById.get(companyId)?.includes(product.code)),
  );
  const productsForCompany = (companyId: string) =>
    selectedProducts.filter((code) => companyProductsById.get(companyId)?.includes(code));

  const companyEnabledInputsById = useMemo(
    () => new Map(companyOptions.map((company) => [company.id, company.enabledInputs ?? {}])),
    [companyOptions],
  );

  // Insumos habilitados no produto (tela de Produtos) e em pelo menos uma das empresas selecionadas.
  const offeredUserInputs = (productCode: string, docType: TypeDocument) => {
    const productInputs =
      allProducts
        .find((product) => product.code === productCode)
        ?.inputs[docType]?.filter((input) => input.enabled) ?? [];
    return productInputs.filter((input) =>
      selectedCompanyIds.some((companyId) => {
        if (!companyProductsById.get(companyId)?.includes(productCode)) return false;
        const enabledForProduct = companyEnabledInputsById.get(companyId)?.[productCode];
        // Empresa sem lista para o produto: o backend considera todos habilitados.
        return !enabledForProduct || Boolean(enabledForProduct[docType]?.includes(input.code));
      }),
    );
  };

  const isUserInputEnabled = (productCode: string, docType: TypeDocument, inputCode: string) => {
    const enabledForProduct = selectedInputs[productCode];
    return !enabledForProduct || Boolean(enabledForProduct[docType]?.includes(inputCode));
  };

  const toggleUserInput = (
    productCode: string,
    docType: TypeDocument,
    inputCode: string,
    enabled: boolean,
  ) =>
    setSelectedInputs((prev) => {
      const enabledForProduct =
        prev[productCode] ??
        (Object.fromEntries(
          DOC_TYPES.map((type) => [type, offeredUserInputs(productCode, type).map((input) => input.code)]),
        ) as Partial<Record<TypeDocument, string[]>>);
      const current = enabledForProduct[docType] ?? [];
      const next = enabled
        ? [...current.filter((code) => code !== inputCode), inputCode]
        : current.filter((code) => code !== inputCode);
      return { ...prev, [productCode]: { ...enabledForProduct, [docType]: next } };
    });

  // Só vão os produtos com escolha explícita; o backend completa os demais com os insumos da empresa
  // e descarta o que a empresa não habilita.
  const inputsForCompany = (companyId: string): CompanyEnabledInputs =>
    Object.fromEntries(
      productsForCompany(companyId)
        .filter((code) => selectedInputs[code])
        .map((code) => [code, selectedInputs[code]]),
    );

  const createMutation = useMutation({
    mutationFn: (requests: Array<{ companyId: string; payload: OperatorPayload }>) =>
      Promise.all(requests.map(({ companyId, payload }) => createCompanyOperator(companyId, payload))),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["all-users"] });
      toast({ title: "Operador criado com sucesso." });
      setIsDrawerOpen(false);
      setFormState(EMPTY_FORM_STATE);
      setSelectedCompanyIds(selectedCompany ? [selectedCompany.id] : []);
    },
    onError: (error: Error) => {
      toast({ title: error.message, variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ companyId, id, payload }: { companyId: string; id: string; payload: OperatorPayload }) =>
      updateCompanyOperator(companyId, id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["all-users"] });
      toast({ title: "Operador atualizado com sucesso." });
      setIsDrawerOpen(false);
      setFormState(EMPTY_FORM_STATE);
      setEditingOperator(null);
    },
    onError: (error: Error) => {
      toast({ title: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: ({ companyId, id }: { companyId: string; id: string }) => deleteCompanyOperator(companyId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["all-users"] });
      toast({ title: "Operador inativado com sucesso." });
      setDeleteTarget(null);
    },
    onError: (error: Error) => {
      toast({ title: error.message, variant: "destructive" });
    },
  });

  const toggleOperatorStatus = (operator: CompanyOperator) => {
    if (!canManageCompany(operator.companyId)) {
      toast({ title: "Você não tem permissão para alterar este operador.", variant: "destructive" });
      return;
    }

    if (operator.status === "DELETED") {
      toast({ title: "Usuário já foi excluído e não pode ser alterado.", variant: "destructive" });
      return;
    }

    const nextStatus: OperatorCompanyStatus = operator.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";

    fetch(`${API_URL}/api/company/${operator.companyId}/users/${operator.id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(data?.message || "Não foi possível alterar o status do usuário.");
        }

        queryClient.invalidateQueries({ queryKey: ["all-users"] });
        toast({
          title: `Usuário ${nextStatus === "ACTIVE" ? "ativado" : "inativado"} com sucesso.`,
        });
      })
      .catch((error: Error) => {
        toast({ title: error.message, variant: "destructive" });
      });
  };

  const filteredOperators = useMemo(() => {
    const visibleOperators = (normalizedOperators ?? []).filter(
      (operator: any) => (operator?.operator?.id ?? "") !== loggedOperatorId,
    );

    const companyFilteredOperators =
      companyFilter === "ALL"
        ? visibleOperators
        : visibleOperators.filter(
            (operator) =>
              operator.companyId === companyFilter || operator.company?.id === companyFilter,
          );

    const term = search.trim().toLowerCase();

    if (!term) {
      return companyFilteredOperators;
    }

    return companyFilteredOperators.filter((operator) => {
      const values = [
        operator?.operator?.name ?? "",
        operator?.operator?.cpf ?? "",
        operator?.operator?.email ?? "",
        operator?.company?.name ?? "",
      ];
      return values.some((value) => value.toLowerCase().includes(term));
    });
  }, [normalizedOperators, loggedOperatorId, search, companyFilter]);

  const openCreateDrawer = () => {
    setEditingOperator(null);
    setFormState({ ...EMPTY_FORM_STATE });
    setSelectedCompanyIds(selectedCompany ? [selectedCompany.id] : []);
    setSelectedProducts(allProducts.map((product) => product.code));
    setSelectedInputs({});
    setExpandedProduct(null);
    setIsDrawerOpen(true);
  };

  const openEditDrawer = (operator: CompanyOperator) => {
    if (!canManageCompany(operator.companyId)) {
      toast({ title: "Você não tem permissão para editar este operador.", variant: "destructive" });
      return;
    }

    setEditingOperator(operator);
    setSelectedCompanyIds([operator.companyId]);
    setSelectedProducts(operator.products ?? []);
    setSelectedInputs(operator.enabledInputs ?? {});
    setExpandedProduct(null);
    setFormState({
      user: operator.operator.user ?? "",
      name: operator.operator.name,
      cpf: operator.operator.cpf,
      email: operator.operator.email ?? "",
      phone: operator.operator.phone,
      role: normalizeOperatorRole(operator.role),
    });
    setIsDrawerOpen(true);
  };

  const submitForm = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!selectedCompanyIds.length) {
      toast({ title: "Selecione pelo menos uma empresa para o operador.", variant: "destructive" });
      return;
    }

    const cleanCpf = formState.cpf.replace(/\D/g, "");
    if (!validateCPF(cleanCpf)) {
      toast({ title: "CPF inválido.", variant: "destructive" });
      return;
    }

    const userCode = formState.user.trim().replace(/\D/g, "").slice(0, 8);
    const emailValue = formState.email.trim().toLowerCase();
    const hasUser = Boolean(userCode);
    const hasEmail = Boolean(emailValue);

    if (hasUser === hasEmail) {
      toast({
        title: "Informe apenas um identificador: usuário ou e-mail.",
        variant: "destructive",
      });
      return;
    }

    if (hasUser && !/^\d{8}$/.test(userCode)) {
      toast({ title: "Usuário deve conter 8 dígitos numéricos.", variant: "destructive" });
      return;
    }

    const companyWithoutProducts = selectedCompanyIds.find(
      (companyId) => productsForCompany(companyId).length === 0,
    );
    if (companyWithoutProducts) {
      const companyName =
        companyOptions.find((company) => company.id === companyWithoutProducts)?.name ?? "a empresa";
      toast({
        title: `Marque ao menos um produto liberado para ${companyName}.`,
        variant: "destructive",
      });
      return;
    }

    const payload: OperatorPayload = {
      name: formState.name.trim(),
      cpf: cleanCpf,
      phone: formState.phone.trim(),
      role: formState.role,
    };

    if (hasUser) {
      payload.user = userCode;
    } else {
      payload.email = emailValue;
    }

    if (editingOperator) {
      updateMutation.mutate({
        companyId: editingOperator.companyId,
        id: editingOperator.id,
        payload: {
          ...payload,
          products: productsForCompany(editingOperator.companyId),
          enabledInputs: inputsForCompany(editingOperator.companyId),
        },
      });
      return;
    }

    createMutation.mutate(
      selectedCompanyIds.map((companyId) => ({
        companyId,
        payload: {
          ...payload,
          products: productsForCompany(companyId),
          enabledInputs: inputsForCompany(companyId),
        },
      })),
    );
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-gray-800">Usuários</h1>
          <p className="text-sm text-gray-500">
            Veja todos os usuários e a empresa na qual cada um está vinculado.
          </p>
        </div>

        <Button onClick={openCreateDrawer} disabled={!selectedCompany && !companyOptions.length}>
          <Plus size={16} className="mr-2" />
          Novo usuário
        </Button>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <CardTitle className="text-base">Todos os usuários</CardTitle>

          <div className="flex w-full max-w-xl flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative w-full max-w-sm">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar por nome, CPF ou e-mail"
                className="w-full rounded-lg border border-gray-200 py-2 pl-9 pr-3 text-sm text-gray-800 placeholder-gray-400 outline-none transition focus:border-gray-300"
              />
            </div>

            <Select value={companyFilter} onValueChange={setCompanyFilter}>
              <SelectTrigger className="w-full sm:w-64">
                <SelectValue placeholder="Todas as empresas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Todas as empresas</SelectItem>
                {companyOptions.map((company) => (
                  <SelectItem key={company.id} value={company.id}>
                    {company.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-10 text-sm text-gray-500">
              <Loader2 size={15} className="mr-2 animate-spin" />
              Carregando users...
            </div>
          ) : isError ? (
            <div className="py-8 text-center text-sm text-red-500">
              Não foi possível carregar os users desta empresa.
            </div>
          ) : filteredOperators.length === 0 ? (
            <div className="py-8 text-center text-sm text-gray-500">
              Nenhum user encontrado para esta empresa.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Empresa</TableHead>
                  <TableHead>CNPJ</TableHead>
                  <TableHead>CPF</TableHead>
                  <TableHead>E-mail</TableHead>
                  <TableHead>Perfil</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Primeiro acesso</TableHead>
                  <TableHead>Criado em</TableHead>
                  {filteredOperators.some((operator) => operator.status !== "DELETED") && (
                    <TableHead className="text-right">Ações</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredOperators.map((operator) => {
                  const itemOperator = operator?.operator ?? {
                    id: "",
                    name: "-",
                    cpf: "-",
                    email: "-",
                    phone: "-",
                  };
                  const itemCompany = operator?.company ?? {
                    id: "",
                    name: "-",
                    cnpj: "-",
                    status: "ACTIVE" as const,
                  };

                  const displayStatus = operator.status;

                  return (
                    <TableRow key={operator.id}>
                      <TableCell className="font-medium text-gray-800">{itemOperator.name}</TableCell>
                      <TableCell>{itemCompany.name}</TableCell>
                      <TableCell>{formatCnpj(itemCompany.cnpj)}</TableCell>
                      <TableCell>{formatCpf(itemOperator.cpf, "display")}</TableCell>
                      <TableCell>{itemOperator.email}</TableCell>
                      <TableCell>{ROLE_LABEL[operator.role] ?? "-"}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Badge variant={OPERATOR_STATUS_VARIANT[displayStatus] ?? "secondary"}>
                            {OPERATOR_STATUS_LABEL[displayStatus] ?? "-"}
                          </Badge>
                          <Switch
                            checked={operator.status === "ACTIVE"}
                            onCheckedChange={() => toggleOperatorStatus(operator)}
                            disabled={operator.status === "DELETED" || !canManageCompany(operator.companyId) || updateMutation.isPending}
                            aria-label={`Alternar status do operador ${itemOperator.name}`}
                          />
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={operator.operator.firstAccess ? "secondary" : "default"}>
                          {operator.operator.firstAccess ? "Pendente" : "Concluído"}
                        </Badge>
                      </TableCell>
                      <TableCell>{formatDateTime(operator.operator.createdAt)}</TableCell>
                      {operator.status !== "DELETED" && (
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openEditDrawer(operator)}
                              disabled={!canManageCompany(operator.companyId)}
                            >
                              <Pencil size={15} />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setDeleteTarget(operator)}
                              disabled={!canManageCompany(operator.companyId)}
                            >
                              <Trash2 size={15} />
                            </Button>
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Drawer open={isDrawerOpen} onOpenChange={setIsDrawerOpen}>
        <DrawerContent className="inset-y-0 right-0 m-0 ml-auto h-full w-full max-w-xl rounded-none border-l bg-background shadow-lg">
          <DrawerHeader>
            <DrawerTitle>{editingOperator ? "Editar usuário" : "Novo usuário"}</DrawerTitle>
          </DrawerHeader>

          <form onSubmit={submitForm} className="min-h-0 w-full flex-1 space-y-4 overflow-y-auto px-4 pb-4">
            <div className="w-full space-y-2">
              <Label htmlFor="operator-user">Usuário</Label>
              <div className="flex w-full min-w-0 items-center gap-2">
                <div className="min-w-0 flex-1">
                  <InputComponent
                    id="operator-user"
                    value={formState.user}
                    readOnly
                    placeholder="8 dígitos"
                    className="w-full min-w-0 bg-muted/30"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  className="shrink-0 whitespace-nowrap"
                  onClick={() =>
                    setFormState((prev) => ({
                      ...prev,
                      user: generateRandomUserCode(),
                      email: "",
                    }))
                  }
                >
                  Gerar usuário
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="operator-name">Nome</Label>
              <InputComponent
                id="operator-name"
                value={formState.name}
                onChange={(event) => setFormState((prev) => ({ ...prev, name: event.target.value }))}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="operator-cpf">CPF</Label>
              <InputComponent
                id="operator-cpf"
                value={formState.cpf}
                onChange={(event) => setFormState((prev) => ({ ...prev, cpf: formatCpf(event.target.value, "input") }))}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="operator-email">E-mail</Label>
              <InputComponent
                id="operator-email"
                type="email"
                value={formState.email}
                disabled={Boolean(formState.user)}
                onChange={(event) => {
                  const nextEmail = event.target.value;
                  setFormState((prev) => ({
                    ...prev,
                    email: nextEmail,
                    user: nextEmail ? "" : prev.user,
                  }));
                }}
                placeholder={formState.user ? "Desabilitado quando há usuário" : "Opcional se o usuário for informado"}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="operator-phone">Telefone</Label>
              <InputComponent
                id="operator-phone"
                value={formState.phone}
                onChange={(event) => setFormState((prev) => ({ ...prev, phone: formatPhone(event.target.value) }))}
                required
              />
            </div>

            <div className="space-y-2">
              <Label>Perfil</Label>
              <Select
                value={formState.role}
                onValueChange={(value: OperatorRole) => setFormState((prev) => ({ ...prev, role: value }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ADMIN">Administrador</SelectItem>
                  <SelectItem value="OPERATOR">Operador</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Empresas vinculadas</Label>
              {companyOptions.length === 0 ? (
                <p className="text-sm text-gray-500">Nenhuma empresa cadastrada.</p>
              ) : (
                <CompanyMultiSelect
                  options={companyOptions}
                  value={selectedCompanyIds}
                  onChange={setSelectedCompanyIds}
                />
              )}
            </div>

            <div className="space-y-2">
              <Label>Produtos liberados para o usuário</Label>
              {availableProducts.length === 0 ? (
                <p className="text-sm text-gray-500">
                  {selectedCompanyIds.length === 0
                    ? "Selecione uma empresa para escolher os produtos."
                    : "A empresa selecionada não tem produtos liberados."}
                </p>
              ) : (
                <>
                  <div className="divide-y rounded-md border">
                    {availableProducts.map((product) => {
                      const checkboxId = `user-product-${product.code}`;
                      const checked = selectedProducts.includes(product.code);
                      const isExpanded = checked && expandedProduct === product.code;
                      const docTypes = DOC_TYPES.filter(
                        (docType) => offeredUserInputs(product.code, docType).length > 0,
                      );
                      const offeredCount = docTypes.reduce(
                        (total, docType) => total + offeredUserInputs(product.code, docType).length,
                        0,
                      );
                      const enabledCount = docTypes.reduce(
                        (total, docType) =>
                          total +
                          offeredUserInputs(product.code, docType).filter((input) =>
                            isUserInputEnabled(product.code, docType, input.code),
                          ).length,
                        0,
                      );

                      return (
                        <div key={product.code} className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            <Checkbox
                              id={checkboxId}
                              checked={checked}
                              onCheckedChange={(value) =>
                                setSelectedProducts((prev) =>
                                  value === true
                                    ? [...prev.filter((code) => code !== product.code), product.code]
                                    : prev.filter((code) => code !== product.code),
                                )
                              }
                            />
                            <Label htmlFor={checkboxId} className="flex-1 cursor-pointer font-normal">
                              {product.name}
                              {!product.active && <span className="ml-1 text-xs text-gray-400">(inativo)</span>}
                            </Label>
                            {checked && offeredCount > 0 && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 gap-1 px-2 text-xs"
                                aria-expanded={isExpanded}
                                onClick={() => setExpandedProduct(isExpanded ? null : product.code)}
                              >
                                Insumos {enabledCount}/{offeredCount}
                                {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                              </Button>
                            )}
                          </div>

                          {isExpanded && (
                            <div className="mt-2 space-y-3 rounded-md bg-muted/40 p-3">
                              {docTypes.map((docType) => (
                                <div key={docType} className="space-y-1.5">
                                  <p className="text-xs font-semibold text-gray-600">{docType}</p>
                                  {offeredUserInputs(product.code, docType).map((input) => {
                                    const inputId = `user-input-${product.code}-${docType}-${input.code}`;
                                    return (
                                      <div key={input.code} className="flex items-center gap-2">
                                        <Checkbox
                                          id={inputId}
                                          checked={isUserInputEnabled(product.code, docType, input.code)}
                                          onCheckedChange={(value) =>
                                            toggleUserInput(product.code, docType, input.code, value === true)
                                          }
                                        />
                                        <Label htmlFor={inputId} className="cursor-pointer text-sm font-normal">
                                          {input.label}
                                        </Label>
                                      </div>
                                    );
                                  })}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {selectedCompanyIds.length > 1 && (
                    <p className="text-xs text-gray-500">
                      Em cada empresa o usuário recebe só os produtos e insumos marcados que ela libera.
                    </p>
                  )}
                </>
              )}
            </div>

            <DrawerFooter className="sticky bottom-0 flex-row justify-end gap-2 border-t bg-background p-0 py-3">
              <Button type="button" variant="outline" onClick={() => setIsDrawerOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending}>
                {createMutation.isPending || updateMutation.isPending
                  ? "Salvando..."
                  : editingOperator
                    ? "Salvar"
                    : "Criar"}
              </Button>
            </DrawerFooter>
          </form>
        </DrawerContent>
      </Drawer>

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir usuário</AlertDialogTitle>
            <AlertDialogDescription>
              Essa ação vai marcar o vínculo do usuário como DELETED para esta empresa, sem remover o cadastro global.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteMutation.isPending}
              onClick={() => {
                if (!deleteTarget) return;
                deleteMutation.mutate({ companyId: deleteTarget.companyId, id: deleteTarget.id });
              }}
            >
              Confirmar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
