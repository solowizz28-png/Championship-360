
import { useEffect, useState } from "preact/hooks";
import { getSupabaseClient } from "./lib/supabase";

type Props = {
  clubId: string | null;
  clubLoading: boolean;
};

type BalanceStatus = "loading" | "ready" | "unavailable" | "not-allocated";

export function ClubAccountBalance({ clubId, clubLoading }: Props) {
  const [balance, setBalance] = useState<number | null>(null);
  const [status, setStatus] = useState<BalanceStatus>("loading");

  useEffect(() => {
    let active = true;

    async function loadBalance() {
      if (clubLoading) {
        setStatus("loading");
        return;
      }

      if (!clubId) {
        setBalance(null);
        setStatus("not-allocated");
        return;
      }

      setStatus("loading");

      try {
        const supabase = getSupabaseClient();

        const { data, error } = await supabase
          .from("club_financial_balances")
          .select("balance")
          .eq("club_id", clubId)
          .maybeSingle();

        if (error) throw error;

        if (!data || data.balance === null || data.balance === undefined) {
          if (active) {
            setBalance(null);
            setStatus("unavailable");
          }
          return;
        }

        const actualBalance = Number(data.balance);

        if (!Number.isFinite(actualBalance)) {
          throw new Error("The club balance returned an invalid value.");
        }

        if (active) {
          setBalance(actualBalance);
          setStatus("ready");
        }
      } catch {
        if (active) {
          setBalance(null);
          setStatus("unavailable");
        }
      }
    }

    loadBalance();

    return () => {
      active = false;
    };
  }, [clubId, clubLoading]);

  let displayValue = "Loading…";

  if (status === "not-allocated") {
    displayValue = "Not allocated";
  } else if (status === "unavailable") {
    displayValue = "Unavailable";
  } else if (status === "ready" && balance !== null) {
    displayValue = `${new Intl.NumberFormat("en-NG", {
      maximumFractionDigits: 0
    }).format(balance)} units`;
  }

  return (
    <div class="c360-balance" aria-live="polite">
      <small>Club account balance</small>
      <strong>{displayValue}</strong>
    </div>
  );
}
