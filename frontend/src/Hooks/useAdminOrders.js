import { useQuery } from "@tanstack/react-query";
import useAxiosPublic from "./useAxiosPublic";

/** Every order, for a manager. One request, so an order that just moved cannot show up twice. */
export default function useAdminOrders() {
  const axiosPublic = useAxiosPublic();
  const { data = [], refetch } = useQuery({ queryKey: ["adminOrders"], queryFn: async () => (await axiosPublic.get("/admin/orders")).data });
  return [data, refetch];
}
