
import { useState } from "preact/hooks";
import { getSupabaseClient } from "./lib/supabase";

type Props = {
  hasClub: boolean;
};

type AllocationResult = {
  status?: string;
  tier?: number;
  groupNumber?: number;
  reason?: string;
};

export function ManagerAllocationPanel({ hasClub }: Props) {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function requestAllocation() {
    setLoading(true);
    setMessage("");
    setError("");

    try {
      const supabase = getSupabaseClient();

      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;

      const user = authData.user;

      if (!user) {
        throw new Error("Your manager session has expired. Please sign in again.");
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("selected_country_code")
        .eq("id", user.id)
        .single();

      if (profileError) throw profileError;

      const countryCode = profile?.selected_country_code;

      if (!countryCode) {
        throw new Error(
          "Your manager profile has no selected football-world country. Please contact support."
        );
      }

      const { data, error: allocationError } = await supabase.rpc(
        "request_manager_allocation",
        {
          p_request_id: crypto.randomUUID(),
          p_country_code: countryCode
        }
      );

      if (allocationError) throw allocationError;

      const result = data as AllocationResult;

      switch (result?.status) {
        case "allocated":
          setMessage(
            "Your club has been allocated successfully. Refreshing your manager workspace…"
          );
          window.setTimeout(() => window.location.reload(), 1200);
          break;

        case "already_managing":
          setMessage(
            "Your account already has a club allocation. Refreshing your workspace…"
          );
          window.setTimeout(() => window.location.reload(), 1200);
          break;

        case "group_required":
          setMessage(
            `Your allocation requires a new Division ${result.tier} group. The group must be provisioned before allocation can continue.`
          );
          break;

        case "no_active_season":
          setError(
            "There is no active season for your selected football world yet."
          );
          break;

        case "blocked":
          setError(
            "The next eligible division currently has no available club. Allocation has not been made."
          );
          break;

        case "pyramid_full":
          setError(
            "There is currently no available place in the competition pyramid."
          );
          break;

        default:
          setError(
            "The allocation service returned an unexpected response. No success has been assumed."
          );
      }
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Club allocation could not be completed."
      );
    } finally {
      setLoading(false);
    }
  }

  if (hasClub) return null;

  return (
    <section
      style={{
        marginBottom: "24px",
        padding: "22px",
        background: "#fff",
        border: "1px solid #dedfd6",
        borderLeft: "4px solid #687B50",
        borderRadius: "5px"
      }}
    >
      <div
        style={{
          color: "#687B50",
          fontSize: "10px",
          fontWeight: 700,
          letterSpacing: "1.5px",
          marginBottom: "9px"
        }}
      >
        MANAGER REGISTRATION · CLUB ALLOCATION
      </div>

      <h2
        style={{
          margin: "0 0 9px",
          fontFamily: "'Exo 2', sans-serif",
          fontSize: "20px"
        }}
      >
        Your football institution starts here.
      </h2>

      <p
        style={{
          margin: "0 0 17px",
          color: "#777b70",
          fontSize: "12px",
          lineHeight: 1.7
        }}
      >
        Request your club in your selected football world. Allocation follows
        the official competition pyramid, beginning with the highest eligible
        division.
      </p>

      <button
        type="button"
        disabled={loading}
        onClick={requestAllocation}
        style={{
          minHeight: "44px",
          padding: "0 18px",
          border: 0,
          borderRadius: "4px",
          background: loading ? "#92958b" : "#E5722F",
          color: "#fff",
          fontSize: "12px",
          fontWeight: 700,
          cursor: loading ? "wait" : "pointer"
        }}
      >
        {loading ? "Processing request…" : "Allocate my club"}
      </button>

      {message && (
        <p
          role="status"
          style={{
            margin: "14px 0 0",
            color: "#4e6035",
            fontSize: "12px",
            lineHeight: 1.7
          }}
        >
          {message}
        </p>
      )}

      {error && (
        <p
          role="alert"
          style={{
            margin: "14px 0 0",
            color: "#a13d2d",
            fontSize: "12px",
            lineHeight: 1.7
          }}
        >
          {error}
        </p>
      )}
    </section>
  );
}
