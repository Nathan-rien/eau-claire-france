import { describe, expect, test } from "bun:test";
import { deptFromInsee, nameSearch, normalizeInsee, parsePrice, parseSispeaId } from "./normalize";

describe("prix SISPEA", () => {
  test("un prix à 0 est non renseigné, valeur brute et anomalie conservées", () => {
    expect(parsePrice(0)).toEqual({ raw: 0, price: null, anomaly: "zero" });
  });
  test("un prix supérieur à 10 €/m³ est conservé avec alerte", () => {
    expect(parsePrice(28.36)).toEqual({ raw: 28.36, price: 28.36, anomaly: "above_10" });
    expect(parsePrice(10)).toEqual({ raw: 10, price: 10, anomaly: null });
  });
  test("un prix absent reste vide", () => {
    expect(parsePrice("")).toEqual({ raw: null, price: null, anomaly: null });
    expect(parsePrice(null)).toEqual({ raw: null, price: null, anomaly: null });
  });
  test("un prix normal est repris tel quel", () => {
    expect(parsePrice(2.43)).toEqual({ raw: 2.43, price: 2.43, anomaly: null });
  });
});

describe("codes INSEE", () => {
  test("les zéros initiaux sont rétablis", () => {
    expect(normalizeInsee(1001)).toBe("01001");
    expect(normalizeInsee("1001.0")).toBe("01001");
  });
  test("Corse et outre-mer sont conservés", () => {
    expect(normalizeInsee("2A004")).toBe("2A004");
    expect(deptFromInsee("2A004")).toBe("2A");
    expect(deptFromInsee("97133")).toBe("971");
    expect(deptFromInsee("01233")).toBe("01");
  });
  test("une valeur vide ou invalide n'est pas devinée", () => {
    expect(normalizeInsee("")).toBeNull();
    expect(normalizeInsee("abc")).toBeNull();
  });
});

test("identifiants et noms de recherche", () => {
  expect(parseSispeaId("ServiceId=182498")).toBe(182498);
  expect(parseSispeaId(182498.0)).toBe(182498);
  expect(nameSearch("L' Abergement-Clémenciat")).toBe("l abergement clemenciat");
});
