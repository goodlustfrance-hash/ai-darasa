import { PasswordRecovery } from "@/components/password-recovery";

export const metadata = {
  title: "Mot de passe oublié",
  robots: { index:false, follow:false },
  referrer: "no-referrer" as const,
};

export default function Page() {
  return <PasswordRecovery reset={false}/>;
}
