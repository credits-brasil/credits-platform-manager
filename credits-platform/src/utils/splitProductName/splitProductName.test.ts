import { describe, expect, it } from "vitest";

import { splitProductName } from ".";

describe("splitProductName", () => {
  it("separa o código do início do nome", () => {
    expect(splitProductName("695 SPC MAIS")).toEqual({ code: "695", name: "SPC MAIS" });
    expect(splitProductName("325 - SPC Maxi")).toEqual({ code: "325", name: "SPC Maxi" });
  });

  it("usa o nome da lista de produtos quando só há o código", () => {
    expect(splitProductName("337", [{ code: "337", name: "SPC Relatório PJ" }])).toEqual({
      code: "337",
      name: "SPC Relatório PJ",
    });
  });

  it("encontra o código pelo nome na lista de produtos", () => {
    expect(splitProductName("Meu Produto", [{ code: "999", name: "meu produto" }])).toEqual({
      code: "999",
      name: "Meu Produto",
    });
  });

  it("cai nos nomes conhecidos, com SPC MIX MAIS antes de SPC MAIS", () => {
    expect(splitProductName("SPC Positivo Intermediário PJ")).toEqual({
      code: "629",
      name: "SPC Positivo Intermediário PJ",
    });
    expect(splitProductName("Novo SPC Mix Mais")).toEqual({ code: "323", name: "Novo SPC Mix Mais" });
  });

  it("deixa o código vazio quando não reconhece o produto", () => {
    expect(splitProductName("Desconhecido")).toEqual({ code: "", name: "Desconhecido" });
    expect(splitProductName(null)).toEqual({ code: "", name: "" });
  });
});
