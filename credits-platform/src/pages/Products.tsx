import { useState } from "react";
import { ArrowDown, ArrowUp, Loader2, Pencil } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { InputComponent } from "@/components";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import {
  Product,
  TypeDocument,
  listProducts,
  reorderProducts,
  updateProduct,
  updateProductInputs,
} from "@/lib/product";

const DOC_TYPES: TypeDocument[] = ["CPF", "CNPJ"];
const DOC_TYPE_LABEL: Record<TypeDocument, string> = {
  CPF: "Pessoa física (CPF)",
  CNPJ: "Pessoa jurídica (CNPJ)",
};
const COLUMN_COUNT = 7;

type EnabledState = Partial<Record<TypeDocument, string[]>>;

function enabledCodes(product: Product): EnabledState {
  const state: EnabledState = {};
  for (const docType of DOC_TYPES) {
    const inputs = product.inputs[docType];
    if (inputs) state[docType] = inputs.filter((input) => input.enabled).map((input) => input.code);
  }
  return state;
}

function InputsSummary({ product, docType }: { product: Product; docType: TypeDocument }) {
  const inputs = product.inputs[docType];
  if (!inputs?.length) return <span className="text-gray-400">-</span>;

  const enabled = inputs.filter((input) => input.enabled).length;

  return (
    <Badge variant={enabled === inputs.length ? "default" : "secondary"}>
      {enabled} de {inputs.length} habilitados
    </Badge>
  );
}

export default function ProductsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [name, setName] = useState("");
  const [enabled, setEnabled] = useState<EnabledState>({});
  const [deactivateTarget, setDeactivateTarget] = useState<Product | null>(null);

  const {
    data: products = [],
    isLoading,
    error,
  } = useQuery({ queryKey: ["products"], queryFn: listProducts });

  const refreshProducts = () => queryClient.invalidateQueries({ queryKey: ["products"] });

  const saveMutation = useMutation({
    mutationFn: async ({
      product,
      nextName,
      state,
    }: {
      product: Product;
      nextName: string;
      state: EnabledState;
    }) => {
      if (nextName !== product.name) {
        await updateProduct(product.code, { name: nextName });
      }

      const original = enabledCodes(product);
      const changedDocTypes = DOC_TYPES.filter((docType) => {
        const before = [...(original[docType] ?? [])].sort().join(",");
        const after = [...(state[docType] ?? [])].sort().join(",");
        return state[docType] !== undefined && before !== after;
      });

      for (const docType of changedDocTypes) {
        await updateProductInputs(product.code, docType, state[docType] ?? []);
      }
    },
    onSuccess: () => {
      refreshProducts();
      toast({ title: "Produto atualizado." });
      setEditingProduct(null);
    },
    onError: (mutationError: Error) => {
      // Parte das alterações pode ter sido salva: recarrega para mostrar o estado real.
      refreshProducts();
      toast({ title: mutationError.message, variant: "destructive" });
    },
  });

  const activeMutation = useMutation({
    mutationFn: ({ product, active }: { product: Product; active: boolean }) =>
      updateProduct(product.code, { active }),
    onSuccess: (_data, { product, active }) => {
      refreshProducts();
      toast({ title: `${product.name} ${active ? "ativado" : "desativado"}.` });
      setDeactivateTarget(null);
    },
    onError: (mutationError: Error) => {
      toast({ title: mutationError.message, variant: "destructive" });
    },
  });

  const reorderMutation = useMutation({
    mutationFn: reorderProducts,
    onSettled: () => refreshProducts(),
    onError: (mutationError: Error) => {
      toast({ title: mutationError.message, variant: "destructive" });
    },
  });

  const moveProduct = (index: number, direction: -1 | 1) => {
    const codes = products.map((product) => product.code);
    const target = index + direction;
    if (target < 0 || target >= codes.length) return;

    [codes[index], codes[target]] = [codes[target], codes[index]];
    reorderMutation.mutate(codes);
  };

  const changeActive = (product: Product, active: boolean) => {
    // Desativar afeta todos os clientes na hora: pede confirmação.
    if (!active) {
      setDeactivateTarget(product);
      return;
    }
    activeMutation.mutate({ product, active: true });
  };

  const openEditor = (product: Product) => {
    setEditingProduct(product);
    setName(product.name);
    setEnabled(enabledCodes(product));
  };

  const toggleInput = (docType: TypeDocument, code: string, value: boolean) => {
    setEnabled((prev) => {
      const current = prev[docType] ?? [];
      return {
        ...prev,
        [docType]: value ? [...current, code] : current.filter((item) => item !== code),
      };
    });
  };

  const setAll = (docType: TypeDocument, value: boolean) => {
    const inputs = editingProduct?.inputs[docType] ?? [];
    setEnabled((prev) => ({
      ...prev,
      [docType]: value ? inputs.map((input) => input.code) : [],
    }));
  };

  const saveEditor = () => {
    if (!editingProduct) return;

    const nextName = name.trim();
    if (!nextName) {
      toast({ title: "Informe o nome do produto.", variant: "destructive" });
      return;
    }

    saveMutation.mutate({ product: editingProduct, nextName, state: enabled });
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-gray-800">Produtos</h1>
        <p className="text-sm text-gray-500">
          Defina a ordem, o nome, a situação e os insumos opcionais de cada produto.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Produtos cadastrados</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[90px]">Ordem</TableHead>
                <TableHead>Produto</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Ativo</TableHead>
                <TableHead>Insumos CPF</TableHead>
                <TableHead>Insumos CNPJ</TableHead>
                <TableHead className="w-[110px] text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={COLUMN_COUNT} className="py-10 text-center text-gray-500">
                    <Loader2 size={18} className="mx-auto animate-spin" />
                  </TableCell>
                </TableRow>
              ) : error ? (
                <TableRow>
                  <TableCell colSpan={COLUMN_COUNT} className="py-10 text-center text-red-600">
                    {(error as Error).message}
                  </TableCell>
                </TableRow>
              ) : (
                products.map((product, index) => (
                  <TableRow key={product.code} className={product.active ? undefined : "bg-gray-50"}>
                    <TableCell>
                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          aria-label={`Subir ${product.name}`}
                          disabled={index === 0 || reorderMutation.isPending}
                          onClick={() => moveProduct(index, -1)}
                        >
                          <ArrowUp size={14} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          aria-label={`Descer ${product.name}`}
                          disabled={index === products.length - 1 || reorderMutation.isPending}
                          onClick={() => moveProduct(index, 1)}
                        >
                          <ArrowDown size={14} />
                        </Button>
                      </div>
                    </TableCell>
                    <TableCell
                      className={product.active ? "font-medium text-gray-800" : "font-medium text-gray-400"}
                    >
                      {product.name}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{product.type}</Badge>
                    </TableCell>
                    <TableCell>
                      <Switch
                        checked={product.active}
                        disabled={activeMutation.isPending}
                        aria-label={product.active ? `Desativar ${product.name}` : `Ativar ${product.name}`}
                        onCheckedChange={(value) => changeActive(product, value)}
                      />
                    </TableCell>
                    <TableCell>
                      <InputsSummary product={product} docType="CPF" />
                    </TableCell>
                    <TableCell>
                      <InputsSummary product={product} docType="CNPJ" />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="outline" size="sm" onClick={() => openEditor(product)}>
                        <Pencil size={14} />
                        Editar
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Sheet open={Boolean(editingProduct)} onOpenChange={(open) => !open && setEditingProduct(null)}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>Editar produto</SheetTitle>
            <SheetDescription>
              Insumos desabilitados deixam de aparecer na consulta e no resultado, e o
              backend recusa quem tentar consultá-los.
            </SheetDescription>
          </SheetHeader>

          {editingProduct && (
            <div className="space-y-6 py-4">
              <div className="space-y-1.5">
                <Label htmlFor="product-name">Nome</Label>
                <InputComponent
                  id="product-name"
                  value={name}
                  onChange={(e) => setName(e.target.value.slice(0, 120))}
                  className="w-full"
                />
                <p className="text-xs text-gray-500">
                  Código {editingProduct.code} · tipo {editingProduct.type}
                </p>
              </div>

              {DOC_TYPES.filter((docType) => editingProduct.inputs[docType]?.length).map(
                (docType) => {
                  const inputs = editingProduct.inputs[docType] ?? [];
                  const enabledForType = enabled[docType] ?? [];

                  return (
                    <section key={docType} className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-gray-800">
                          {DOC_TYPE_LABEL[docType]}
                        </h3>
                        <div className="flex gap-1">
                          <Button type="button" variant="ghost" size="sm" onClick={() => setAll(docType, true)}>
                            Habilitar todos
                          </Button>
                          <Button type="button" variant="ghost" size="sm" onClick={() => setAll(docType, false)}>
                            Desabilitar todos
                          </Button>
                        </div>
                      </div>

                      <div className="divide-y rounded-md border">
                        {inputs.map((input) => {
                          const switchId = `input-${docType}-${input.code}`;
                          return (
                            <div key={input.code} className="flex items-center justify-between gap-3 px-3 py-2.5">
                              <Label htmlFor={switchId} className="cursor-pointer font-normal">
                                {input.label}
                                <span className="ml-2 text-xs text-gray-400">{input.code}</span>
                              </Label>
                              <Switch
                                id={switchId}
                                checked={enabledForType.includes(input.code)}
                                onCheckedChange={(value) => toggleInput(docType, input.code, value)}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  );
                },
              )}
            </div>
          )}

          <SheetFooter>
            <Button disabled={saveMutation.isPending || !editingProduct} onClick={saveEditor}>
              {saveMutation.isPending && <Loader2 size={15} className="animate-spin" />}
              Salvar alterações
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <AlertDialog
        open={Boolean(deactivateTarget)}
        onOpenChange={(open) => !open && setDeactivateTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Desativar produto</AlertDialogTitle>
            <AlertDialogDescription>
              "{deactivateTarget?.name}" vai sumir do menu de todos os clientes e as consultas dele
              serão recusadas. A configuração das empresas e dos usuários fica guardada e volta a
              valer quando o produto for ativado de novo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={activeMutation.isPending}
              onClick={() =>
                deactivateTarget && activeMutation.mutate({ product: deactivateTarget, active: false })
              }
            >
              Desativar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
