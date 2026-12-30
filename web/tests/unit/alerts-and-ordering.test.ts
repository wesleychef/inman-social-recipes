import { describe, expect, it } from "vitest";

import { buildOrder, orderToText } from "@/domain/ordering";
import { findPriceAlerts } from "@/domain/price-alerts";

import {
  buildKitchen,
  buildOffer,
  buildProduct,
  newSupplier,
  trustedSupplier,
} from "../helpers/build-kitchen";

function alertsFor(price: number, previousPrice: number, acknowledgedPrice: number | null = null) {
  const offer = buildOffer({ price, previousPrice, acknowledgedPrice });
  return findPriceAlerts(
    buildKitchen({ products: [buildProduct({ id: "flour", offers: [offer] })] }),
  );
}

describe("findPriceAlerts", () => {
  it("flags a move at the limit and ignores a smaller one", () => {
    expect(alertsFor(21, 20)).toHaveLength(1);
    expect(alertsFor(20.9, 20)).toHaveLength(0);
  });

  it("flags drops as well as increases", () => {
    expect(alertsFor(18, 20)[0].changePercent).toBeCloseTo(-10);
  });

  it("uses the tighter limit for expensive packs", () => {
    expect(alertsFor(103, 100)[0].isExpensive).toBe(true);
    expect(alertsFor(10.3, 10)).toHaveLength(0);
  });

  it("stays quiet once a price has been marked seen", () => {
    expect(alertsFor(30, 20, 30)).toHaveLength(0);
    expect(alertsFor(35, 20, 30)).toHaveLength(1);
  });
});

describe("buildOrder", () => {
  const flour = buildProduct({
    id: "Flour",
    offers: [buildOffer({ packQuantity: 50, price: 40 })],
  });
  const fish = buildProduct({
    id: "Swordfish",
    offers: [buildOffer({ id: "fish", supplier: newSupplier, price: 16 })],
  });

  it("groups by supplier and holds back anything unapproved", () => {
    const order = buildOrder(buildKitchen({ products: [flour, fish] }), {
      Flour: 2,
      Swordfish: 1,
    });
    expect(order.suppliers).toHaveLength(1);
    expect(order.suppliers[0]).toMatchObject({ supplierName: trustedSupplier.name, total: 80 });
    expect(order.needsApproval.map(({ product }) => product.id)).toEqual(["Swordfish"]);
    expect(order.approvedTotal).toBe(80);
  });

  it("points out a cheaper supplier that isn't approved", () => {
    const twoSuppliers = buildProduct({
      id: "Garlic",
      offers: [
        buildOffer({ id: "approved", price: 5 }),
        buildOffer({ id: "cheaper", supplier: newSupplier, price: 4 }),
      ],
    });
    const order = buildOrder(buildKitchen({ products: [twoSuppliers] }), { Garlic: 1 });
    expect(order.suppliers[0].lines[0].cheaperUnapprovedOffer?.id).toBe("cheaper");
  });

  it("writes the order as plain text", () => {
    const order = buildOrder(buildKitchen({ products: [flour] }), { Flour: 2 });
    expect(orderToText(order)).toBe("Harbor Foodservice\n2 x Flour, 50 lb, $40.00");
  });
});
