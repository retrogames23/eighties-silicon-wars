import { useTranslation } from "react-i18next";
import type { InvestorId } from "@/lib/game/Investors";
import { vcById } from "@/lib/vcCharacters";

/** Porträt eines Investors mit Sprechblase, am oberen Rand des Blatts. */
export const InvestorHero = ({ id }: { id: InvestorId }) => {
  const { t } = useTranslation("financing");
  const vc = vcById(id);
  return (
    <figure className="relative -mx-4 h-44 overflow-hidden border-y-4" style={{ background: vc.backdrop }}>
      <img
        key={id} src={vc.image} alt="" width={288} height={288}
        className="absolute -right-4 top-0 h-72 w-72 object-cover animate-in fade-in slide-in-from-right-8 [mask-image:linear-gradient(90deg,transparent,#000_20%)]"
      />
      <figcaption className="absolute left-4 top-5 w-[40%] max-w-[11rem] rounded-2xl rounded-br-sm border-2 bg-white px-3 py-2 text-base font-semibold leading-tight">
        {t(`cast.${id}.line`)}
      </figcaption>
    </figure>
  );
};
