import { useTranslation } from "react-i18next";
import { appealFor, orderGaps, type OrderDevice, type OrderTerms } from "@/lib/game/BigOrders";

/** Passt der Entwurf zum Großauftrag, der gerade auf dem Schreibtisch liegt? */
export const OrderCheck = ({ order, device }: { order: OrderTerms; device: OrderDevice }) => {
  const { t } = useTranslation("desk");
  const points = appealFor(device, order), gaps = orderGaps(device, order);
  return (
    <p className={`text-sm ${gaps.length > 0 ? "text-amber" : "text-primary"}`}>
      {gaps.length > 0
        ? t("order.draftLacks", { client: t(`order.clients.${order.client}.name`), list: gaps.map(g => t(`order.gaps.${g}`, { points })).join(", "), points: order.appeal })
        : t("order.draftFits", { client: t(`order.clients.${order.client}.name`), points })}
    </p>
  );
};
