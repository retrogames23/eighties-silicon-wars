import { useTranslation } from "react-i18next";
import { Why } from "@/components/desk/List";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const TOPICS = ["buyers", "budgets", "production", "capacity", "supply", "family", "projects", "credit", "investors", "rivals"] as const;

interface Props {
  open: boolean;
  onClose: () => void;
  /** Blendet das geführte erste Jahr wieder ein; fehlt, wenn es läuft oder vorbei ist. */
  onShowGuide?: () => void;
}

/** Ziel und Ablauf in wenigen Sätzen, alles Weitere zum Nachschlagen. */
export const GameHelp = ({ open, onClose, onShowGuide }: Props) => {
  const { t } = useTranslation("story");
  return (
    <Dialog open={open} onOpenChange={next => { if (!next) onClose(); }}>
      <DialogContent className="max-w-xl gap-5 p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="pr-10 text-left text-xl">{t("help.title")}</DialogTitle>
          <DialogDescription className="text-left text-sm text-foreground">{t("help.goal")}</DialogDescription>
        </DialogHeader>
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          {["desk", "turn", "report"].map(k => <li key={k}>{t(`help.round.${k}`)}</li>)}
        </ol>
        {onShowGuide && <Button variant="outline" className="h-12 md:h-11" onClick={onShowGuide}>{t("help.showGuide")}</Button>}
        <section className="text-sm">
          <h3 className="mb-1 font-semibold">{t("help.lookUp")}</h3>
          <div className="divide-y border-y">
            {TOPICS.map(k => <div key={k}><Why title={t(`help.topics.${k}.title`)}><p>{t(`help.topics.${k}.text`)}</p></Why></div>)}
          </div>
        </section>
      </DialogContent>
    </Dialog>
  );
};
