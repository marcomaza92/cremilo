import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import styles from "./page.module.css";
import { createOperation } from "./actions";
import { UserData, UserInfo } from "@/types/user";
import ExpensesSection from "./ExpensesSection";
import GastosFijosSection from "./GastosFijosSection";
import IngresosSection from "./IngresosSection";
import TarjetasSection from "./TarjetasSection";
import SummaryBoxes from "@/app/components/SummaryBoxes/SummaryBoxes";

const initialUser: UserInfo = {
  id: "",
  first_name: "Franco",
  last_name: "Milazzo",
  birthday: "24-07-1990",
  age: 18,
  address: "Fake St. 123",
  city: "Salta",
  country: "Argentina",
  role: 0,
};

const Dashboard = async () => {
  const supabase = await createClient();

  const { data, error } = await supabase.auth.getUser();
  if (error || !data?.user) {
    redirect("/login");
  }

  const { data: userInfo }: UserData = await supabase
    .from("users")
    .select()
    .eq("id", data.user.id);

  const currentUser: UserInfo = { ...initialUser };

  const stored = userInfo?.[0];
  if (stored) {
    Object.assign(
      currentUser,
      Object.fromEntries(
        Object.keys(initialUser).map((key) => [key, stored[key as keyof UserInfo]]),
      ),
    );
  }

  console.log(currentUser);

  return (
    <div className={styles.page}>
      <header className={styles.page__header}>
        <h1 className={styles.page__greeting}>
          Hello, {currentUser.first_name}
        </h1>
        <p className={styles.page__email}>{data.user.email}</p>
      </header>

      <main className={styles.page__content}>
        <SummaryBoxes />
        <IngresosSection />
        <GastosFijosSection />
        <TarjetasSection />
        <ExpensesSection />
      </main>
    </div>
  );
};

export default Dashboard;
