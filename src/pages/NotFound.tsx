import { Link } from "react-router-dom";
import { useTranslation } from "@/lib/i18n";

/* TRAK-433: the page a wrong address lands on speaks like the rest of Trak (sentence case, plain words) and does not log a
   console error for a visit, which is not a fault in the app. It still sits outside the coach's frame, as the route does.
   TRAK-785: in the language showing. */
const NotFound = () => {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-screen items-center justify-center bg-ground px-5">
      <div className="grid max-w-sm gap-2 text-center">
        <h1 className="text-card font-medium text-ink">{t('common:notFoundTitle')}</h1>
        <p className="text-caption text-ink-3">{t('common:notFoundBody')}</p>
        <Link to="/" className="mt-2 text-caption text-primary underline">{t('common:notFoundHome')}</Link>
      </div>
    </div>
  );
};

export default NotFound;
