import { useTranslation } from "react-i18next";
import { useToast } from "@/hooks/use-toast";
import { Toast, ToastClose, ToastDescription, ToastProvider, ToastTitle, ToastViewport } from "@/components/ui/toast";

export function Toaster() {
  const { toasts, dismiss } = useToast();
  const { t } = useTranslation("common");

  return (
    <ToastProvider label={t("common:notification")}>
      {toasts.map(function ({ id, title, description, action, ...props }) {
        return (
          // Antippen schließt. Sonst hielte die Berührung die Uhr an und die Meldung bliebe stehen.
          <Toast key={id} {...props} onClick={e => { if (!(e.target as Element).closest("button")) dismiss(id); }}>
            <div className="grid gap-1">
              {title && <ToastTitle>{title}</ToastTitle>}
              {description && <ToastDescription>{description}</ToastDescription>}
            </div>
            {action}
            <ToastClose aria-label={t("common:close")} />
          </Toast>
        );
      })}
      <ToastViewport />
    </ToastProvider>
  );
}
