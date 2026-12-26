import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BrazilSchematicMap, projectRegion, REGIONAL_POINTS, REGIONAL_SCALE_20KM } from "./BrazilSchematicMap";
import { REGIONAL_LANDCOVER_BOUNDS, REGIONAL_LANDCOVER_LEGEND, REGIONAL_LANDCOVER_DATA_URI } from "./regionalLandcover2021";

describe("Journey regional geographic map", () => {
  const position = (id: string) => {
    const point = REGIONAL_POINTS.find(p => p.id === id)!;
    return projectRegion(point.lat, point.lon);
  };

  it("preserves real north/south and east/west relationships", () => {
    const sp = position("sp"), gru = position("gru"), guarulhos = position("guarulhos");
    const cgh = position("cgh"), campinas = position("campinas"), vcp = position("vcp");
    const itu = position("itu"), maeda = position("maeda");
    expect(gru.x).toBeGreaterThan(guarulhos.x);
    expect(guarulhos.x).toBeGreaterThan(sp.x);
    expect(gru.y).toBeLessThan(guarulhos.y);
    expect(guarulhos.y).toBeLessThan(sp.y);
    expect(cgh.y).toBeGreaterThan(sp.y);
    expect(campinas.y).toBeLessThan(vcp.y);
    expect(vcp.y).toBeLessThan(itu.y);
    expect(itu.x).toBeGreaterThan(maeda.x);
    expect(itu.y).toBeLessThan(maeda.y);
    expect(maeda.x).toBeLessThan(sp.x);
    expect(maeda.y).toBeLessThan(sp.y);
    for (const point of REGIONAL_POINTS) {
      const {x, y} = projectRegion(point.lat, point.lon);
      expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(320);
      expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(320);
    }
  });

  it("aligns the bundled land-cover grid with the same geographic map frame", () => {
    const {left,right,top,bottom} = REGIONAL_LANDCOVER_BOUNDS;
    expect(projectRegion(top,left)).toEqual({x:0,y:0});
    expect(projectRegion(bottom,right).x).toBeCloseTo(320,8);
    expect(projectRegion(bottom,right).y).toBeCloseTo(320,8);
    expect(REGIONAL_LANDCOVER_LEGEND.flatMap(c=>c.codes).sort((a,b)=>a-b)).toEqual([0,10,20,30,40,50,60,70,80,90,95,100]);
  });

  it("uses a scale consistent with coordinates", () => {
    const origin = projectRegion(-23.4, -47.2);
    const north20 = projectRegion(-23.4+20/111.195, -47.2);
    const east20 = projectRegion(-23.4, -47.2+20/(111.195*Math.cos(23.4*Math.PI/180)));
    expect(origin.y-north20.y).toBeCloseTo(REGIONAL_SCALE_20KM, 5);
    expect(east20.x-origin.x).toBeCloseTo(REGIONAL_SCALE_20KM, 5);
  });

  it.each(["en", "pt"] as const)("renders geographic context and complete airport names (%s)", lang => {
    const { container } = render(<BrazilSchematicMap lang={lang} />);
    expect(screen.getByRole("img")).toHaveAccessibleDescription();
    expect(screen.getByTestId("regional-land")).toBeInTheDocument();
    expect(screen.getByTestId("regional-landcover")).toHaveAttribute("href",REGIONAL_LANDCOVER_DATA_URI);
    expect(REGIONAL_LANDCOVER_DATA_URI).toMatch(/^data:image\/png;base64,iVBOR/);
    const legend = screen.getByTestId("regional-landcover-legend");
    for (const item of REGIONAL_LANDCOVER_LEGEND) expect(legend).toHaveTextContent(item[lang]);
    expect(screen.getByText("ESA WorldCover 2021 v200")).toHaveAttribute("href","https://doi.org/10.5281/zenodo.7254221");
    expect(screen.getByTestId("region-point-maeda")).toBeInTheDocument();
    expect(screen.getByTestId("region-point-itu")).toBeInTheDocument();
    expect(screen.getByTestId("region-point-guarulhos")).toBeInTheDocument();
    expect(screen.getByTestId("region-point-gru")).toBeInTheDocument();
    expect(screen.getByText(/São Paulo–Guarulhos/)).toBeInTheDocument();
    expect(screen.getByText(/São Paulo–Congonhas/)).toBeInTheDocument();
    expect(screen.getByText(/Viracopos.*Campinas/)).toBeInTheDocument();
    expect(screen.getByText(/Road routes are not shown|Sem rotas rodoviárias/)).toBeInTheDocument();
    // All dashed lines are geographic grid axes, never point-to-point itineraries.
    for (const line of container.querySelectorAll("line[stroke-dasharray]")) {
      expect(line.getAttribute("x1") === line.getAttribute("x2") || line.getAttribute("y1") === line.getAttribute("y2")).toBe(true);
    }
  });
});
