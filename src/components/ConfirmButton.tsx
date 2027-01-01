import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

interface Props extends Omit<ButtonProps, "onClick"> {
  /** Die Frage, etwa „Atari 800 vom Markt nehmen?“ */
  question: string;
  /** Was danach gilt. */
  consequence: ReactNode;
  /** Aufschrift des bestätigenden Knopfs. */
  action: string;
  destructive?: boolean;
  onConfirm: () => void;
}

/** Knopf für Entscheidungen, die sich nicht zurücknehmen lassen: fragt erst nach. */
export const ConfirmButton = ({ question, consequence, action, destructive = false, onConfirm, ...button }: Props) => {
  const { t } = useTranslation("common");
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button {...button} /></DialogTrigger>
      <DialogContent role="alertdialog" className="w-[calc(100%-2rem)] max-w-md rounded-lg">
        <DialogHeader>
          <DialogTitle className="pr-10 text-left leading-snug">{question}</DialogTitle>
          <DialogDescription className="text-left">{consequence}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2">
          <Button variant="outline" className="min-h-[44px]" onClick={() => setOpen(false)}>{t("common:cancel")}</Button>
          <Button
            variant={destructive ? "destructive" : "default"} className="min-h-[44px]"
            onClick={() => { setOpen(false); onConfirm(); }}
          >{action}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
