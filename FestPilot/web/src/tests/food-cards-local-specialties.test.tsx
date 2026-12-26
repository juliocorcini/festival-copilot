import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FoodCards } from "../routes/guide/visuals/FoodCards";

describe("São Paulo food visual", () => {
  it.each(["pt", "en"] as const)("preserves four original items and adds four local classics in %s", lang => {
    render(<FoodCards lang={lang} />);
    const names = lang === "pt"
      ? ["Pastel de feira", "Coxinha e pão de queijo", "Pizza paulistana", "Doces e bebidas", "Sanduíche de mortadela", "Pastel de bacalhau", "Feijoada", "Lanche de pernil"]
      : ["Pastel de feira", "Coxinha & pão de queijo", "Pizza, SP style", "Sweets & drinks", "Mortadella sandwich", "Salt cod pastel", "Feijoada", "Pork shoulder sandwich"];
    names.forEach(name => expect(screen.getByText(name, { exact: true })).toBeTruthy());
    expect(screen.getByText(/Rua da Cantareira 306/)).toBeTruthy();
    expect(screen.getByText(/Viaduto Nove de Julho 193/)).toBeTruthy();
    const sources = screen.getAllByRole("link");
    expect(sources).toHaveLength(3);
    expect(sources[0].getAttribute("href")).toBe("https://todospelocentro.prefeitura.sp.gov.br/eventos/roteiro-mercado-municipal");
    expect(sources[2].getAttribute("href")).toBe("https://www.estadaolanches.com.br/historia.html");
  });
});
