import { PageHeader } from "@/components/page-header";
import { AccountForm } from "../account-form";

export default function NewAccountPage() {
  return (
    <>
      <PageHeader title="Add account" back="/accounts" />
      <AccountForm />
    </>
  );
}
