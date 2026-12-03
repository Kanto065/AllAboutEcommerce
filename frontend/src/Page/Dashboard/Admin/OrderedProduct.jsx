import usePurchased from "../../../Hooks/usePurchased";
import OrderList from "./OrderList";

export default function OrderedProduct() {
  const [orders, refetch] = usePurchased();
  return <OrderList title="New orders" orders={orders} refetch={refetch} statuses={["pending", "confirmed"]} />;
}
