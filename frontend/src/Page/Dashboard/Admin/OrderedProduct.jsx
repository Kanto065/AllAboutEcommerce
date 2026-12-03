import usePurchased from "../../../Hooks/usePurchased";
import useSold from "../../../Hooks/useSold";
import { STATUS_STEPS } from "../../../Components/ui";
import OrderList from "./OrderList";

// Every order in one place: the ones still to handle come first, then those already sent or delivered.
export default function OrderedProduct() {
  const [open, refetchOpen] = usePurchased();
  const [sent, refetchSent] = useSold();
  const refetch = () => Promise.all([refetchOpen(), refetchSent()]);
  return <OrderList title="Orders" orders={[...open, ...sent]} refetch={refetch} statuses={STATUS_STEPS} />;
}
