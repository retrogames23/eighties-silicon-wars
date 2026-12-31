import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";

const NotFound = () => {
  const { t } = useTranslation("ui");
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-crt p-4 font-mono">
      <div className="text-center space-y-4">
        <h1 className="text-4xl font-bold neon-text text-neon-green">404</h1>
        <p className="text-xl text-muted-foreground">{t("notFound.text")}</p>
        <Link to="/" className="text-neon-cyan underline hover:text-neon-green">{t("notFound.home")}</Link>
      </div>
    </div>
  );
};

export default NotFound;
