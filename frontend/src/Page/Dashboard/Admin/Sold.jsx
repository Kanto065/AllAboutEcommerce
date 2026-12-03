import useSold from "../../../Hooks/useSold";
import OrderList from "./OrderList";

export default function Sold() {
  const [orders, refetch] = useSold();
  return <OrderList title="Sent & delivered" orders={orders} refetch={refetch} statuses={["on the way", "delivered"]} />;
}
