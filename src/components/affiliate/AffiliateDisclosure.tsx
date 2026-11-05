import { Info } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';

interface Props {
  className?: string;
}

/** Mention obligatoire de l'Accord Partenaires Amazon (§5) : toujours visible, jamais repliée. */
export const AMAZON_ASSOCIATE_STATEMENT = {
  fr: 'En tant que Partenaire Amazon, je réalise un bénéfice sur les achats remplissant les conditions requises.',
  en: 'As an Amazon Associate I earn from qualifying purchases.',
};

const DETAIL = {
  fr: "Cette page contient des liens affiliés Amazon : InfoEau perçoit une commission sur les achats effectués via ces liens, sans coût supplémentaire pour vous. Les produits présentés sont choisis par la rédaction ; pour chacun, nous indiquons ce qu'il traite et ce qu'il ne traite pas, y compris lorsque son efficacité n'est pas démontrée.",
  en: 'This page contains Amazon affiliate links: InfoEau earns a commission on purchases made through these links, at no extra cost to you. Products are selected by our editorial team; for each one we state what it treats and what it does not, including when its effectiveness is not proven.',
};

export default function AffiliateDisclosure({ className = '' }: Props) {
  const { language } = useLanguage();
  const lang = language === 'en' ? 'en' : 'fr';

  return (
    <p
      className={`flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-sm leading-relaxed text-foreground ${className}`}
    >
      <Info className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
      <span>
        <strong className="font-semibold">{AMAZON_ASSOCIATE_STATEMENT[lang]}</strong> {DETAIL[lang]}
      </span>
    </p>
  );
}
