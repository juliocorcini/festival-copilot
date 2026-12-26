import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NeighborhoodCards } from "../routes/guide/visuals/NeighborhoodCards";
import { AreaCompare } from "../routes/guide/visuals/AreaCompare";
import { TransportCompare } from "../routes/guide/visuals/TransportCompare";

describe("São Paulo neighbourhood and hotel context visuals", () => {
  it.each(["pt", "en"] as const)("shows required neighbourhoods, realistic transport and safety caveat (%s)", lang => {
    const { container } = render(<NeighborhoodCards lang={lang} />);
    for (const name of ["Avenida Paulista / Jardins", "Pinheiros / Vila Madalena", "Itaim Bibi / Faria Lima", "Vila Mariana", "Moema", "Perdizes", "Alto de Pinheiros", "Brooklin / Berrini", "Campo Belo"]) {
      expect(screen.getByText(name, { exact: true })).toBeTruthy();
    }
    const content = container.textContent ?? "";
    expect(content).toMatch(/Liberdade (é outro bairro|is a separate district)/);
    expect(content).toContain("Brooklin Paulista");
    expect(content).toContain(lang === "pt" ? "Nenhum bairro é garantia de segurança" : "No neighbourhood guarantees safety");
    expect(content).toContain(lang === "pt" ? "VOLTA do festival" : "festival RETURN stop");
    expect(content).not.toMatch(/Japan Town/);
  });
  it.each(["pt", "en"] as const)("compares real addresses and return logistics in the hotel visual (%s)", lang => {
    const { container } = render(<AreaCompare lang={lang} />);
    const content = container.textContent ?? "";
    expect(content).toContain("Indaiatuba / Sorocaba / Campinas");
    expect(content).not.toContain("Jundiaí");
    expect(content).toContain(lang === "pt" ? "desembarque da VOLTA" : "RETURN drop-off");
    expect(content).toContain(lang === "pt" ? "Proximidade não garante shuttle" : "Proximity alone does not guarantee a shuttle");
  });
  it.each(["pt", "en"] as const)("distinguishes official festival transport from private excursions (%s)", lang => {
    render(<TransportCompare lang={lang} />);
    const privateHeading = screen.getByText(lang === "pt" ? "Excursão privada de parceiro de viagem" : "Private travel-partner excursion");
    const officialHeading = screen.getByText(lang === "pt" ? "Ônibus oficial do festival (shuttle)" : "Official festival bus (shuttle)");
    expect(privateHeading.closest(".glass")?.textContent).toContain("Juca na Balada");
    expect(officialHeading.closest(".glass")?.textContent).not.toContain("Juca na Balada");
    expect(screen.getByText(lang === "pt" ? "Refeições ou hospedagem somente se constarem no pacote" : "Lodging or meals only if stated in the package")).toBeTruthy();
  });
});
