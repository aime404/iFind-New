import { useLocale } from "../i18n/LocaleContext";
import { Card } from "../components/ui/Card";
import { Input, Select } from "../components/ui/FormFields";
import { Button } from "../components/ui/Button";

export function AccountPage() {
  const { t } = useLocale();

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      <Card className="space-y-4">
        <h1 className="text-xl font-bold text-slate-900">{t("action.login")}</h1>
        <p className="text-xs text-slate-500">{t("rule.noSms")}</p>
        <Select id="login-id-type" label="Login Identifier Type">
          <option value="email">Email Address</option>
          <option value="registration_number">Registration Number</option>
          <option value="phone_number">Phone Number</option>
        </Select>
        <Input id="login-id" label="Identifier" placeholder="Enter selected identifier" />
        <Input id="login-pw" label="Password" type="password" />
        <Button className="w-full" disabled>
          {t("action.login")} (M4)
        </Button>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900">{t("action.register")}</h2>
        <p className="text-xs text-slate-500">
          Personal email addresses are accepted. Reporting is available immediately; institutional
          verification is reviewed manually by Campus Admins.
        </p>
        <Input id="reg-name" label="Full Name" placeholder="e.g. Aline Mukamana" />
        <Input id="reg-email" label="Email Address" type="email" placeholder="name@example.com" />
        <Input id="reg-phone" label="Phone Number (Optional — No SMS)" />
        <Button variant="secondary" className="w-full" disabled>
          {t("action.register")} (M4)
        </Button>
      </Card>
    </div>
  );
}
