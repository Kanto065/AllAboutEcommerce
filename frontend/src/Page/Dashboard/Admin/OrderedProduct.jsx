import useAdminOrders from "../../../Hooks/useAdminOrders";
import usePurchased from "../../../Hooks/usePurchased";
import { STATUS_STEPS } from "../../../Components/ui";
import OrderList from "./OrderList";

const toHandle = (o) => Number(o.status === "pending" || o.status === "confirmed");

// Every order in one place: the ones still to handle come first, then those already sent or delivered.
export default function OrderedProduct() {
  const [data, reload] = useAdminOrders();
  const [, refetchBadge] = usePurchased();
  const refetch = () => Promise.all([reload(), refetchBadge()]);
  return <OrderList title="Orders" orders={[...data].sort((a, b) => toHandle(b) - toHandle(a))} refetch={refetch} statuses={STATUS_STEPS} />;
}
