import { IconRoleParent } from '@/components/icons/TrakIcons';
import { useTranslation } from '@/lib/i18n';

const ParentInfoPage = () => {
  const { t } = useTranslation();
  return (
    <div className="app-container flex flex-col items-center justify-center px-6 py-12 min-h-screen">
      <div className="w-16 h-16 rounded-full border border-line bg-surface flex items-center justify-center mb-6">
        <IconRoleParent size={32} />
      </div>
      <h1 className="text-title text-foreground mb-4 text-center">{t('signIn:parentAccessTitle')}</h1>
      <p className="text-muted-foreground text-center text-caption max-w-[300px] mb-6">
        {t('signIn:parentAccessOnlyInvite')}
      </p>
      <p className="text-muted-foreground text-center text-caption max-w-[300px] mb-8">
        {t('signIn:parentAccessAsk')}
      </p>
      <a href="/" className="text-primary text-caption font-medium hover:underline">
        {t('signIn:backToHome')}
      </a>
    </div>
  );
};

export default ParentInfoPage;
