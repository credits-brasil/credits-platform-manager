import { useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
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
import { Label } from "@/components/ui/label";
import { InputComponent } from "@/components";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { formatCnpj } from "@/utils/formatCNPJ";
import { validateCNPJ } from "@/utils/validateCNPJ";
import {
  Company,
  CompanyEnabledInputs,
  CompanyCreatePayload,
  CompanyProductTrials,
  CompanyStatus,
  createCompany,
  deleteCompany,
  listCompanies,
  toggleCompanyStatus,
  updateCompany,
} from "@/lib/company";
import { useCNPJServices } from "@/lib/cnpj";
import { listProducts, type TypeDocument } from "@/lib/product";

const STATUS_LABEL: Record<CompanyStatus, string> = {
  ACTIVE: "Ativa",
  INACTIVE: "Inativa",
  DELETED: "Excluída",
};

const STATUS_BADGE_VARIANT: Record<
  CompanyStatus,
  "default" | "secondary" | "destructive"
> = {
  ACTIVE: "default",
  INACTIVE: "secondary",
  DELETED: "destructive",
};

const EMPTY_FORM_STATE = {
  cnpj: "",
  name: "",
  operator_SPC: "",
  operator_SPC_password: "",
  daily_limit_consults: "100",
  monthly_limit_consults: "1000",
  products: [] as string[],
  enabledInputs: {} as CompanyEnabledInputs,
  productTrials: {} as Record<string, TrialFormState>,
  status: "ACTIVE" as "ACTIVE" | "INACTIVE",
};

type TrialFormState = { startsAt: string; endsAt: string; maxConsultations: string };

const EMPTY_TRIAL: TrialFormState = { startsAt: "", endsAt: "", maxConsultations: "" };

function toTrialFormState(trials: CompanyProductTrials | undefined) {
  return Object.fromEntries(
    Object.entries(trials ?? {}).map(([code, trial]) => [
      code,
      { startsAt: trial.startsAt, endsAt: trial.endsAt, maxConsultations: String(trial.maxConsultations) },
    ]),
  ) as Record<string, TrialFormState>;
}

/** Hoje em Brasília, como AAAA-MM-DD. */
function todayInBrasilia() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

/** Degustação ativa hoje: dentro do período (datas inclusivas). */
function isTrialActive(trial: { startsAt: string; endsAt: string }) {
  const today = todayInBrasilia();
  return trial.startsAt <= today && today <= trial.endsAt;
}

function formatTrialDate(value: string) {
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

const DOC_TYPES: TypeDocument[] = ["CPF", "CNPJ"];

function formatDate(value: string | null) {
  if (!value) return "-";

  return new Date(value).toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

export default function CompaniesPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [showSpcPassword, setShowSpcPassword] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Company | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Company | null>(null);
  const [formState, setFormState] = useState(EMPTY_FORM_STATE);
  const [expandedProduct, setExpandedProduct] = useState<string | null>(null);

  // Produtos da tabela products, com os insumos que cada um oferece (tela de Produtos).
  const { data: productConfig = [], isLoading: isLoadingProductConfig } = useQuery({
    queryKey: ["products"],
    queryFn: listProducts,
  });
  const allProductCodes = productConfig.map((product) => product.code);

  const offeredInputs = (productCode: string, docType: TypeDocument) =>
    productConfig
      .find((product) => product.code === productCode)
      ?.inputs[docType]?.filter((input) => input.enabled) ?? [];

  // Produto ainda sem lista (recém-marcado): todos os insumos dele contam como habilitados,
  // e o backend grava todos ao salvar.
  const isCompanyInputEnabled = (productCode: string, docType: TypeDocument, inputCode: string) => {
    const enabledForProduct = formState.enabledInputs[productCode];
    return !enabledForProduct || Boolean(enabledForProduct[docType]?.includes(inputCode));
  };

  const allProductInputCodes = (productCode: string) => {
    const inputs = productConfig.find((product) => product.code === productCode)?.inputs ?? {};
    return Object.fromEntries(
      DOC_TYPES.map((docType) => [docType, (inputs[docType] ?? []).map((input) => input.code)]),
    ) as Partial<Record<TypeDocument, string[]>>;
  };

  const toggleCompanyInput = (
    productCode: string,
    docType: TypeDocument,
    inputCode: string,
    enabled: boolean,
  ) =>
    setFormState((prev) => {
      const enabledForProduct = prev.enabledInputs[productCode] ?? allProductInputCodes(productCode);
      const current = enabledForProduct[docType] ?? [];
      const next = enabled
        ? [...current.filter((code) => code !== inputCode), inputCode]
        : current.filter((code) => code !== inputCode);

      return {
        ...prev,
        enabledInputs: {
          ...prev.enabledInputs,
          [productCode]: { ...enabledForProduct, [docType]: next },
        },
      };
    });
  const setTrialField = (productCode: string, field: keyof TrialFormState, value: string) =>
    setFormState((prev) => ({
      ...prev,
      productTrials: {
        ...prev.productTrials,
        [productCode]: { ...(prev.productTrials[productCode] ?? EMPTY_TRIAL), [field]: value },
      },
    }));

  const toggleTrial = (productCode: string, enabled: boolean) =>
    setFormState((prev) => {
      const { [productCode]: _removed, ...rest } = prev.productTrials;
      return { ...prev, productTrials: enabled ? { ...rest, [productCode]: EMPTY_TRIAL } : rest };
    });

  const { search: cnpjSearch } = useCNPJServices(formState.cnpj.replace(/\D/g, ""));

  useEffect(() => {
    const timeout = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 400);

    return () => clearTimeout(timeout);
  }, [search]);

  const {
    data: companies = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["companies", debouncedSearch],
    queryFn: () => listCompanies(debouncedSearch),
  });

  useEffect(() => {
    if (!cnpjSearch.data?.company?.name) {
      return;
    }

    const companyName = cnpjSearch.data.company.name?.trim();
    if (!companyName) {
      return;
    }

    setFormState((prev) => ({
      ...prev,
      name: prev.name ? prev.name : companyName,
    }));
  }, [cnpjSearch.data]);

  const createMutation = useMutation({
    mutationFn: createCompany,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["companies"] });
      toast({ title: "Empresa criada com sucesso." });
      setIsFormOpen(false);
    },
    onError: (error: Error) => {
      toast({ title: error.message, variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: CompanyCreatePayload & { status?: "ACTIVE" | "INACTIVE" };
    }) => updateCompany(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["companies"] });
      toast({ title: "Empresa atualizada com sucesso." });
      setIsFormOpen(false);
    },
    onError: (error: Error) => {
      toast({ title: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteCompany,
    onSuccess: (_, id) => {
      queryClient.setQueriesData({ queryKey: ["companies"] }, (oldData: Company[] | undefined) => {
        if (!oldData) {
          return oldData;
        }

        return oldData.map((company) =>
          company.id === id ? { ...company, status: "DELETED" } : company,
        );
      });

      toast({ title: "Empresa excluída com sucesso." });
      setDeleteTarget(null);
    },
    onError: (error: Error) => {
      toast({ title: error.message, variant: "destructive" });
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: toggleCompanyStatus,
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: ["companies"] });
      const company = companies.find((item) => item.id === id);
      const nextStatus = company?.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
      toast({
        title: `Empresa ${nextStatus === "ACTIVE" ? "ativada" : "inativada"} com sucesso.`,
      });
    },
    onError: (error: Error) => {
      toast({ title: error.message, variant: "destructive" });
    },
  });

  const filteredCompanies = companies;

  const openCreateForm = () => {
    setEditingCompany(null);
    setExpandedProduct(null);
    // Empresa nova começa sem produtos: quem cadastra escolhe quais liberar.
    setFormState({ ...EMPTY_FORM_STATE });
    setIsFormOpen(true);
  };

  const openEditForm = (company: Company) => {
    setEditingCompany(company);
    setFormState({
      cnpj: company.cnpj,
      name: company.name,
      operator_SPC: company.operator_SPC ?? "",
      operator_SPC_password: "",
      daily_limit_consults: String(company.limit_consults_daily),
      monthly_limit_consults: String(company.limit_consults_monthly),
      products: company.products ?? [],
      enabledInputs: company.enabledInputs ?? {},
      productTrials: toTrialFormState(company.productTrials),
      status: company.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
    });
    setExpandedProduct(null);
    setIsFormOpen(true);
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const cleanCnpj = formState.cnpj.replace(/\D/g, "");
    if (!validateCNPJ(cleanCnpj)) {
      toast({ title: "CNPJ inválido.", variant: "destructive" });
      return;
    }

    if (formState.products.length === 0) {
      toast({ title: "Selecione ao menos um produto.", variant: "destructive" });
      return;
    }

    const productTrials: CompanyProductTrials = {};
    for (const [code, trial] of Object.entries(formState.productTrials)) {
      if (!formState.products.includes(code)) continue;
      const productName = productConfig.find((product) => product.code === code)?.name ?? code;
      const maxConsultations = Number(trial.maxConsultations);

      if (!trial.startsAt || !trial.endsAt || !Number.isInteger(maxConsultations) || maxConsultations < 1) {
        toast({
          title: `Degustação de ${productName}: informe início, fim e o máximo de consultas.`,
          variant: "destructive",
        });
        return;
      }

      if (trial.endsAt < trial.startsAt) {
        toast({
          title: `Degustação de ${productName}: o fim deve ser igual ou depois do início.`,
          variant: "destructive",
        });
        return;
      }

      productTrials[code] = { startsAt: trial.startsAt, endsAt: trial.endsAt, maxConsultations };
    }

    const dailyLimit = Number(formState.daily_limit_consults) || 0;
    const monthlyLimit = Number(formState.monthly_limit_consults) || 0;

    const payload: CompanyCreatePayload & { status?: "ACTIVE" | "INACTIVE" } = {
      cnpj: cleanCnpj,
      name: formState.name.trim(),
      operator_SPC: formState.operator_SPC.trim() || undefined,
      limit_consults_daily: dailyLimit,
      limit_consults_monthly: monthlyLimit,
      products: formState.products,
      // Só os produtos marcados. Produto marcado sem lista recebe todos os insumos no backend.
      enabledInputs: Object.fromEntries(
        Object.entries(formState.enabledInputs).filter(([code]) =>
          formState.products.includes(code),
        ),
      ),
      productTrials,
      ...(formState.operator_SPC_password.trim()
        ? { operator_SPC_password: formState.operator_SPC_password.trim() }
        : {}),
    };

    if (editingCompany) {
      updateMutation.mutate({
        id: editingCompany.id,
        payload: { ...payload, status: formState.status },
      });

      return;
    }

    createMutation.mutate(payload);
  };

  const isSubmitting = createMutation.isPending || updateMutation.isPending;
  const hasActionsColumn = filteredCompanies.some((company) => company.status !== "DELETED");

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-800">Empresas</h1>
          <p className="text-sm text-gray-500">
            Consulte as empresas cadastradas na plataforma.
          </p>
        </div>

        <Button onClick={openCreateForm}>
          <Plus size={16} />
          Nova empresa
        </Button>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <CardTitle className="text-base">Empresas cadastradas</CardTitle>

          <div className="relative w-full max-w-xs">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nome, CNPJ ou operador"
              className="w-full rounded-lg border border-gray-200 py-2 pl-9 pr-3 text-sm text-gray-800 placeholder-gray-400 outline-none transition focus:border-gray-300"
            />
          </div>
        </CardHeader>

        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Empresa</TableHead>
                <TableHead>CNPJ</TableHead>
                <TableHead>Limite mensal</TableHead>
                <TableHead>Limite diário</TableHead>
                <TableHead>Degustação</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Criada em</TableHead>
                {hasActionsColumn && <TableHead className="text-right">Ações</TableHead>}
              </TableRow>
            </TableHeader>

            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={hasActionsColumn ? 8 : 7} className="py-6 text-center text-sm text-gray-500">
                    Carregando empresas...
                  </TableCell>
                </TableRow>
              ) : isError ? (
                <TableRow>
                  <TableCell colSpan={hasActionsColumn ? 8 : 7} className="py-6 text-center text-sm text-red-500">
                    Não foi possível carregar as empresas.
                  </TableCell>
                </TableRow>
              ) : filteredCompanies.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={hasActionsColumn ? 8 : 7} className="py-6 text-center text-sm text-gray-500">
                    Nenhuma empresa encontrada.
                  </TableCell>
                </TableRow>
              ) : (
                filteredCompanies.map((company) => (
                  <TableRow key={company.id}>
                    <TableCell className="font-medium text-gray-800">
                      {company.name}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{formatCnpj(company.cnpj)}</TableCell>
                    <TableCell>{company.limit_consults_monthly}</TableCell>
                    <TableCell>{company.limit_consults_daily}</TableCell>
                    <TableCell>
                      {(() => {
                        const activeTrials = Object.entries(company.productTrials ?? {}).filter(
                          ([, trial]) => isTrialActive(trial),
                        );
                        if (activeTrials.length === 0) {
                          return <span className="text-sm text-gray-400">Não</span>;
                        }
                        return (
                          <div
                            className="space-y-1"
                            title={activeTrials
                              .map(([code, trial]) => {
                                const productName =
                                  productConfig.find((product) => product.code === code)?.name ?? code;
                                return `${productName}: ${formatTrialDate(trial.startsAt)} a ${formatTrialDate(trial.endsAt)}, até ${trial.maxConsultations} consultas`;
                              })
                              .join("\n")}
                          >
                            <Badge variant="outline" className="border-amber-300 text-amber-700">
                              Ativa
                            </Badge>
                            {activeTrials.map(([code, trial]) => (
                              <p key={code} className="whitespace-nowrap text-xs text-gray-500">
                                <span className="font-medium text-gray-700">
                                  {productConfig.find((product) => product.code === code)?.name ?? code}
                                </span>
                                : {formatTrialDate(trial.startsAt)} a {formatTrialDate(trial.endsAt)}
                              </p>
                            ))}
                          </div>
                        );
                      })()}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Badge variant={STATUS_BADGE_VARIANT[company.status]}>
                          {STATUS_LABEL[company.status]}
                        </Badge>
                        {company.status !== "DELETED" && (
                          <Switch
                            checked={company.status === "ACTIVE"}
                            onCheckedChange={() => toggleStatusMutation.mutate(company.id)}
                            disabled={toggleStatusMutation.isPending}
                            aria-label={`Alternar status de ${company.name}`}
                          />
                        )}
                      </div>
                    </TableCell>
                    <TableCell>{formatDate(company.createdAt)}</TableCell>
                    {company.status !== "DELETED" && (
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openEditForm(company)}
                          >
                            <Pencil size={15} />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeleteTarget(company)}
                          >
                            <Trash2 size={15} />
                          </Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Sheet open={isFormOpen} onOpenChange={setIsFormOpen}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>
              {editingCompany ? "Editar empresa" : "Nova empresa"}
            </SheetTitle>
          </SheetHeader>

          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5 col-span-2">
                <Label htmlFor="cnpj">CNPJ</Label>
                <InputComponent
                  id="cnpj"
                  value={formState.cnpj}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      cnpj: formatCnpj(e.target.value, "input"),
                    }))
                  }
                  placeholder="00.000.000/0000-00"
                  autoComplete="on"
                  required
                  className="w-full"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="name">Nome</Label>
              <InputComponent
                id="name"
                value={formState.name}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder="Nome da empresa"
                autoComplete="organization"
                required
                className="w-full"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="operator_SPC">Usuário Web Service SPC</Label>
                <InputComponent
                  id="operator_SPC"
                  value={formState.operator_SPC}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, operator_SPC: e.target.value }))
                  }
                  placeholder="Usuário SPC"
                  autoComplete="username"
                  required={!editingCompany}
                  className="w-full"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="operator_SPC_password">Senha Web Service SPC</Label>
                <div className="relative">
                  <InputComponent
                    id="operator_SPC_password"
                    type={showSpcPassword ? "text" : "password"}
                    value={formState.operator_SPC_password}
                    className="w-full pr-10"
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        operator_SPC_password: e.target.value,
                      }))
                    }
                    placeholder="Senha do Web Service"
                    autoComplete="current-password"
                    required={!editingCompany}
                  />
                  <button
                    type="button"
                    aria-label={showSpcPassword ? "Ocultar senha" : "Mostrar senha"}
                    onClick={() => setShowSpcPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700"
                  >
                    {showSpcPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="daily_limit_consults">Limite de consultas diárias</Label>
                <InputComponent
                  id="daily_limit_consults"
                  type="number"
                  min={0}
                  value={formState.daily_limit_consults}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      daily_limit_consults: e.target.value,
                    }))
                  }
                  placeholder="100"
                  className="w-full"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="monthly_limit_consults">Limite de consultas mensais</Label>
                <InputComponent
                  id="monthly_limit_consults"
                  type="number"
                  min={0}
                  value={formState.monthly_limit_consults}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      monthly_limit_consults: e.target.value,
                    }))
                  }
                  placeholder="1000"
                  className="w-full"
                />
              </div>
            </div>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium leading-none">Produtos liberados</legend>
              <p className="text-xs text-muted-foreground">
                Os usuários da empresa só conseguem consultar os produtos marcados. Abra um
                produto marcado para escolher os insumos habilitados para a empresa nele. Em
                degustação, o produto só pode ser consultado no período e até o máximo de consultas.
              </p>
              <div className="divide-y rounded-md border">
                {productConfig.map((product) => {
                  const checkboxId = `product-${product.code}`;
                  const checked = formState.products.includes(product.code);
                  const isExpanded = checked && expandedProduct === product.code;
                  const docTypes = DOC_TYPES.filter(
                    (docType) => offeredInputs(product.code, docType).length > 0,
                  );
                  const offeredCount = docTypes.reduce(
                    (total, docType) => total + offeredInputs(product.code, docType).length,
                    0,
                  );
                  const enabledCount = docTypes.reduce(
                    (total, docType) =>
                      total +
                      offeredInputs(product.code, docType).filter((input) =>
                        isCompanyInputEnabled(product.code, docType, input.code),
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
                            setFormState((prev) => ({
                              ...prev,
                              products:
                                value === true
                                  ? allProductCodes.filter(
                                      (code) => code === product.code || prev.products.includes(code),
                                    )
                                  : prev.products.filter((code) => code !== product.code),
                            }))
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
                            onClick={() =>
                              setExpandedProduct(isExpanded ? null : product.code)
                            }
                          >
                            Insumos {enabledCount}/{offeredCount}
                            {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                          </Button>
                        )}
                      </div>

                      {checked && (
                        <div className="mt-2 pl-6">
                          <div className="flex items-center gap-2">
                            <Checkbox
                              id={`trial-${product.code}`}
                              checked={Boolean(formState.productTrials[product.code])}
                              onCheckedChange={(value) => toggleTrial(product.code, value === true)}
                            />
                            <Label
                              htmlFor={`trial-${product.code}`}
                              className="cursor-pointer text-xs font-normal text-gray-600"
                            >
                              Degustação
                            </Label>
                          </div>
                          {formState.productTrials[product.code] && (
                            <div className="mt-2 grid grid-cols-3 gap-2">
                              <div className="space-y-1">
                                <Label htmlFor={`trial-start-${product.code}`} className="text-xs">
                                  Início
                                </Label>
                                <InputComponent
                                  id={`trial-start-${product.code}`}
                                  type="date"
                                  value={formState.productTrials[product.code].startsAt}
                                  onChange={(e) => setTrialField(product.code, "startsAt", e.target.value)}
                                  className="w-full"
                                />
                              </div>
                              <div className="space-y-1">
                                <Label htmlFor={`trial-end-${product.code}`} className="text-xs">
                                  Fim
                                </Label>
                                <InputComponent
                                  id={`trial-end-${product.code}`}
                                  type="date"
                                  value={formState.productTrials[product.code].endsAt}
                                  onChange={(e) => setTrialField(product.code, "endsAt", e.target.value)}
                                  className="w-full"
                                />
                              </div>
                              <div className="space-y-1">
                                <Label htmlFor={`trial-max-${product.code}`} className="text-xs">
                                  Máx. consultas
                                </Label>
                                <InputComponent
                                  id={`trial-max-${product.code}`}
                                  type="number"
                                  min={1}
                                  value={formState.productTrials[product.code].maxConsultations}
                                  onChange={(e) =>
                                    setTrialField(product.code, "maxConsultations", e.target.value)
                                  }
                                  placeholder="50"
                                  className="w-full"
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {isExpanded && (
                        <div className="mt-2 space-y-3 rounded-md bg-muted/40 p-3">
                          {docTypes.map((docType) => (
                            <div key={docType} className="space-y-1.5">
                              <p className="text-xs font-semibold text-gray-600">{docType}</p>
                              {offeredInputs(product.code, docType).map((input) => {
                                const inputId = `company-input-${product.code}-${docType}-${input.code}`;
                                return (
                                  <div key={input.code} className="flex items-center gap-2">
                                    <Checkbox
                                      id={inputId}
                                      checked={isCompanyInputEnabled(product.code, docType, input.code)}
                                      onCheckedChange={(value) =>
                                        toggleCompanyInput(product.code, docType, input.code, value === true)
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
              {isLoadingProductConfig && (
                <p className="text-xs text-muted-foreground">Carregando insumos dos produtos...</p>
              )}
            </fieldset>

            <SheetFooter>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting && <Loader2 size={15} className="animate-spin" />}
                {editingCompany ? "Salvar alterações" : "Criar empresa"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir empresa</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir "{deleteTarget?.name}"? A empresa não
              será removida do banco, apenas marcada como excluída.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteMutation.isPending}
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </div>
  );
}
